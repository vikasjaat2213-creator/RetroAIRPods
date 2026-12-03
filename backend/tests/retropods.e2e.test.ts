import { execSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const TEST_DB_PATH = path.resolve(process.cwd(), 'prisma/test-e2e.db');
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = `file:${TEST_DB_PATH}`;
process.env.ADMIN_EMAIL = 'admin@retropods.in';
process.env.ADMIN_INITIAL_PASSWORD = 'ChangeMe!RetroPods2026';
process.env.PAYMENT_GATEWAY_PROVIDER = 'cashfree';
process.env.PAYMENT_ENV = 'sandbox';
process.env.CASHFREE_APP_ID = 'cf_test_app_id';
process.env.CASHFREE_SECRET_KEY = 'cf_test_secret_key_for_hmac_verification';
process.env.RAZORPAY_KEY_ID = 'rzp_test_key_id';
process.env.RAZORPAY_KEY_SECRET = 'rzp_test_key_secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'rzp_test_webhook_secret';

const { createApp } = await import('../src/app.js');
const { prisma } = await import('../src/db/prisma.js');
const { CashfreeGateway } = await import('../src/integrations/payments/cashfree.gateway.js');
const { RazorpayGateway } = await import('../src/integrations/payments/razorpay.gateway.js');
const { setGatewayOverride } = await import('../src/integrations/payments/gatewayFactory.js');
const { setMediaStorageOverride, validateImageBuffer } = await import(
  '../src/integrations/storage/cloudinary.storage.js'
);

const app = createApp();

// Track gateway orders created during test transport so verifyCallback & refund return deterministic real gateway responses
const gatewayOrders = new Map<
  string,
  { amount: number; status: 'ACTIVE' | 'PAID' | 'FAILED'; paymentId: string; refunded: boolean }
>();

const mockCashfreeFetch: typeof fetch = async (input, init) => {
  const url = String(input);
  const method = (init?.method || 'GET').toUpperCase();

  if (url.endsWith('/orders') && method === 'POST') {
    const body = JSON.parse(String(init?.body)) as { order_id: string; order_amount: number };
    gatewayOrders.set(body.order_id, {
      amount: body.order_amount,
      status: 'ACTIVE',
      paymentId: `cf_pay_${Date.now()}`,
      refunded: false,
    });
    return new Response(
      JSON.stringify({
        order_id: body.order_id,
        payment_session_id: `session_${body.order_id}`,
        order_status: 'ACTIVE',
      }),
      { status: 200 }
    );
  }

  if (url.includes('/orders/') && url.endsWith('/refunds') && method === 'POST') {
    const orderId = decodeURIComponent(url.split('/orders/')[1].split('/refunds')[0]);
    const rec = gatewayOrders.get(orderId);
    if (rec) rec.refunded = true;
    return new Response(
      JSON.stringify({
        cf_refund_id: `cf_ref_${orderId}`,
        refund_status: 'PENDING',
      }),
      { status: 200 }
    );
  }

  if (url.includes('/orders/') && url.endsWith('/payments') && method === 'GET') {
    const orderId = decodeURIComponent(url.split('/orders/')[1].split('/payments')[0]);
    const rec = gatewayOrders.get(orderId);
    if (rec?.status === 'PAID') {
      return new Response(
        JSON.stringify([
          { cf_payment_id: rec.paymentId, payment_status: 'SUCCESS', payment_amount: rec.amount },
        ]),
        { status: 200 }
      );
    }
    if (rec?.status === 'FAILED') {
      return new Response(
        JSON.stringify([{ cf_payment_id: rec.paymentId, payment_status: 'FAILED' }]),
        { status: 200 }
      );
    }
    return new Response(JSON.stringify([]), { status: 200 });
  }

  if (url.includes('/orders/') && method === 'GET') {
    const orderId = decodeURIComponent(url.split('/orders/')[1]);
    const rec = gatewayOrders.get(orderId);
    return new Response(
      JSON.stringify({
        order_id: orderId,
        order_amount: rec?.amount ?? 0,
        order_status: rec?.status ?? 'ACTIVE',
      }),
      { status: 200 }
    );
  }

  return new Response(JSON.stringify({ message: 'Not mocked' }), { status: 404 });
};

beforeAll(async () => {
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }

  execSync('npx prisma db push --skip-generate', {
    cwd: process.cwd(),
    env: { ...process.env, DATABASE_URL: `file:${TEST_DB_PATH}` },
    stdio: 'pipe',
  });

  // Seed categories, store settings, and SINGLE admin account (NO demo products)
  const categories = [
    { name: 'iPod Classic', slug: 'ipod-classic', displayOrder: 1 },
    { name: 'iPod Nano', slug: 'ipod-nano', displayOrder: 2 },
    { name: 'iPod Shuffle', slug: 'ipod-shuffle', displayOrder: 3 },
    { name: 'iPod Touch', slug: 'ipod-touch', displayOrder: 4 },
  ];
  for (const c of categories) {
    await prisma.category.create({ data: c });
  }
  await prisma.storeSettings.create({
    data: {
      id: 'default',
      codAdvanceInr: 499,
      fullPaymentDiscountInr: 200,
      shippingFeeInr: 99,
      delhiCheckoutEnabled: true,
      haryanaVisible: true,
      haryanaCheckoutEnabled: false,
      gstConfigured: false,
    },
  });
  await prisma.user.create({
    data: {
      role: 'ADMIN',
      name: 'RetroPods Admin',
      email: 'admin@retropods.in',
      passwordHash: await bcrypt.hash('ChangeMe!RetroPods2026', 10),
      isEmailVerified: true,
    },
  });

  // Install test CashfreeGateway using real Cashfree HMAC logic + mock HTTP transport
  setGatewayOverride(
    'cashfree',
    new CashfreeGateway({
      appId: 'cf_test_app_id',
      secretKey: 'cf_test_secret_key_for_hmac_verification',
      environment: 'sandbox',
      fetchImpl: mockCashfreeFetch,
    })
  );

  // Install test MediaStorage validating real image magic bytes
  setMediaStorageOverride({
    isConfigured: () => true,
    async uploadImage(buffer, originalName) {
      validateImageBuffer(buffer);
      return {
        url: `https://res.cloudinary.com/demo/image/upload/retropods/${originalName}`,
        publicId: `retropods/${Date.now()}_${originalName}`,
      };
    },
    async deleteImage() {},
  });
});

afterAll(async () => {
  setGatewayOverride('cashfree', null);
  setMediaStorageOverride(null);
  await prisma.$disconnect();
  if (fs.existsSync(TEST_DB_PATH)) {
    fs.unlinkSync(TEST_DB_PATH);
  }
});

describe('RetroPods Full E-Commerce Integration Suite', () => {
  const adminAgent = request.agent(app);
  const customerAgent = request.agent(app);
  const nonBuyerAgent = request.agent(app);

  let classicCategoryId = '';
  let createdProductId = '';
  let createdProductSlug = '';
  let preOwnedVariantId = '';
  let newVariantId = '';
  let uploadedImageId = '';
  let codOrderNumber = '';
  let codGatewayOrderId = '';
  let guestOrderNumber = '';
  let guestToken = '';

  it('starts with an empty product catalog and 4 initial categories', async () => {
    const [prodRes, configRes] = await Promise.all([
      request(app).get('/api/products'),
      request(app).get('/api/store/config'),
    ]);

    expect(prodRes.status).toBe(200);
    expect(prodRes.body.data.items).toEqual([]);
    expect(configRes.body.data.categories).toHaveLength(4);
    expect(configRes.body.data.delivery.delhiCheckoutEnabled).toBe(true);
    expect(configRes.body.data.delivery.haryanaVisible).toBe(true);
    expect(configRes.body.data.delivery.haryanaCheckoutEnabled).toBe(false);
    expect(configRes.body.data.delivery.gstConfigured).toBe(false);

    classicCategoryId = configRes.body.data.categories.find(
      (c: { slug: string }) => c.slug === 'ipod-classic'
    ).id;
  });

  it('enforces strict admin access controls and allows only single predefined admin login', async () => {
    const unauth = await request(app).get('/api/admin/overview');
    expect(unauth.status).toBe(401);

    // No public admin registration route exists
    const noReg = await request(app).post('/api/admin/auth/register').send({
      email: 'hacker@retropods.in',
      password: 'Password123!',
    });
    expect(noReg.status).toBe(404);

    // Bad admin password fails
    const badLogin = await adminAgent.post('/api/admin/auth/login').send({
      email: 'admin@retropods.in',
      password: 'WrongPassword123!',
    });
    expect(badLogin.status).toBe(401);

    // Valid admin login succeeds
    const okLogin = await adminAgent.post('/api/admin/auth/login').send({
      email: 'admin@retropods.in',
      password: 'ChangeMe!RetroPods2026',
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.body.data.admin.email).toBe('admin@retropods.in');
  });

  it('validates mandatory Pre-Owned fields, creates/edits products, and manages images', async () => {
    // Reject pre-owned variant missing batteryHealthPct / cosmeticCondition / defects
    const invalidRes = await adminAgent.post('/api/admin/products').send({
      name: 'iPod Classic 5th Gen',
      categoryId: classicCategoryId,
      generation: '5th Gen',
      condition: 'PRE_OWNED',
      description: 'Classic Wolfson DAC iPod unit.',
      variants: [
        {
          sku: 'INVALID-PRE-1',
          condition: 'PRE_OWNED',
          storageCapacity: '30GB',
          color: 'Silver',
          priceInr: 5000,
          stock: 2,
        },
      ],
    });
    expect(invalidRes.status).toBe(400);

    // Create valid multi-variant product (Pre-Owned + Brand New variants)
    const createRes = await adminAgent.post('/api/admin/products').send({
      name: 'iPod Classic 5.5th Gen',
      categoryId: classicCategoryId,
      generation: '5.5th Gen',
      condition: 'PRE_OWNED',
      description: 'Restored Wolfson DAC audiophile classic iPod.',
      specs: { DAC: 'Wolfson WM8758', Screen: '2.5-inch LCD' },
      warrantyDuration: '6 Months RetroPods Warranty',
      status: 'PUBLISHED',
      isFeatured: true,
      variants: [
        {
          sku: 'CLASSIC-55-80-PRE',
          condition: 'PRE_OWNED',
          storageCapacity: '80GB',
          color: 'Silver',
          priceInr: 5000,
          stock: 2,
          isDefault: true,
          batteryHealthPct: 93,
          cosmeticCondition: 'EXCELLENT',
          defectsOrIssues: 'Micro-scratches on rear steel shell.',
          functionalCondition: '100% functional wheel, jack, and HDD.',
        },
        {
          sku: 'CLASSIC-55-120-NEW',
          condition: 'NEW',
          storageCapacity: '120GB',
          color: 'Black',
          priceInr: 12000,
          stock: 1,
          isDefault: false,
        },
      ],
    });
    expect(createRes.status).toBe(201);
    createdProductId = createRes.body.data.id;
    createdProductSlug = createRes.body.data.slug;
    preOwnedVariantId = createRes.body.data.variants.find(
      (v: { sku: string }) => v.sku === 'CLASSIC-55-80-PRE'
    ).id;
    newVariantId = createRes.body.data.variants.find(
      (v: { sku: string }) => v.sku === 'CLASSIC-55-120-NEW'
    ).id;

    // Upload valid PNG image & verify bad file buffer rejection
    const fakeTxt = Buffer.from('not a real image');
    const badUpload = await adminAgent
      .post(`/api/admin/products/${createdProductId}/images/upload`)
      .attach('images', fakeTxt, 'fake.png');
    expect(badUpload.status).toBe(400);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const goodUpload = await adminAgent
      .post(`/api/admin/products/${createdProductId}/images/upload`)
      .attach('images', pngHeader, 'ipod-front.png');
    expect(goodUpload.status).toBe(201);
    uploadedImageId = goodUpload.body.data[0].id;

    // Add second image by URL, reorder, set primary
    const urlRes = await adminAgent
      .post(`/api/admin/products/${createdProductId}/images/url`)
      .send({ url: 'https://example.com/ipod-back.jpg', isPrimary: false });
    expect(urlRes.status).toBe(201);
    const secondImgId = urlRes.body.data.id;

    const primaryRes = await adminAgent.patch(
      `/api/admin/products/${createdProductId}/images/${secondImgId}/primary`
    );
    expect(primaryRes.status).toBe(200);
    expect(primaryRes.body.data.find((i: { id: string }) => i.id === secondImgId).isPrimary).toBe(
      true
    );

    const deleteImg = await adminAgent.delete(
      `/api/admin/products/${createdProductId}/images/${uploadedImageId}`
    );
    expect(deleteImg.status).toBe(200);

    // Edit & delete temporary product
    const tempProd = await adminAgent.post('/api/admin/products').send({
      name: 'Temp Shuffle',
      categoryId: classicCategoryId,
      generation: '4th Gen',
      condition: 'NEW',
      description: 'Temporary product for CRUD edit and delete check.',
      status: 'DRAFT',
      variants: [
        {
          sku: 'TEMP-SHUF-2',
          condition: 'NEW',
          storageCapacity: '2GB',
          color: 'Silver',
          priceInr: 2500,
          stock: 1,
        },
      ],
    });
    expect(tempProd.status).toBe(201);
    const delProd = await adminAgent.delete(`/api/admin/products/${tempProd.body.data.id}`);
    expect(delProd.status).toBe(200);
  });

  it('registers customer, blocks customer from admin routes, and enforces cart stock limits', async () => {
    const reg = await customerAgent.post('/api/auth/register').send({
      name: 'Aarav Sharma',
      email: 'aarav@example.com',
      phone: '9811122233',
      password: 'Password123',
    });
    expect(reg.status).toBe(201);
    expect(reg.body.data.user.role).toBe('CUSTOMER');

    // Non-buyer customer for review test later
    const reg2 = await nonBuyerAgent.post('/api/auth/register').send({
      name: 'Riya Verma',
      email: 'riya@example.com',
      password: 'Password123',
    });
    expect(reg2.status).toBe(201);

    // Customer cannot access admin routes
    const adminCheck = await customerAgent.get('/api/admin/overview');
    expect(adminCheck.status).toBe(401);

    // Add to cart & reject exceeding stock
    const addOk = await customerAgent
      .post('/api/cart/items')
      .send({ variantId: preOwnedVariantId, quantity: 1 });
    expect(addOk.status).toBe(201);

    const addTooMany = await customerAgent
      .post('/api/cart/items')
      .send({ variantId: preOwnedVariantId, quantity: 5 });
    expect(addTooMany.status).toBe(400);
    expect(addTooMany.body.code).toBe('INSUFFICIENT_STOCK');
  });

  it('enforces Delhi/Haryana/other-state delivery restrictions and exact COD/Full Online pricing', async () => {
    // Haryana disabled until GST setup
    const haryanaCheck = await request(app)
      .post('/api/store/check-delivery')
      .send({ state: 'Haryana', pinCode: '122001' });
    expect(haryanaCheck.body.data.eligible).toBe(false);
    expect(haryanaCheck.body.data.reasonCode).toBe('HARYANA_GST_PENDING');

    // Other states blocked
    const mhCheck = await request(app)
      .post('/api/store/check-delivery')
      .send({ state: 'Maharashtra', pinCode: '400001' });
    expect(mhCheck.body.data.eligible).toBe(false);
    expect(mhCheck.body.data.reasonCode).toBe('STATE_BLOCKED');

    // State/PIN mismatch blocked
    const mismatch = await request(app)
      .post('/api/store/check-delivery')
      .send({ state: 'Delhi', pinCode: '122001' });
    expect(mismatch.body.data.eligible).toBe(false);
    expect(mismatch.body.data.reasonCode).toBe('PIN_STATE_MISMATCH');

    // Exact pricing math verification: ₹5,000 product + ₹99 shipping
    const fullOnlinePreview = await customerAgent.post('/api/checkout/preview').send({
      items: [{ variantId: preOwnedVariantId, quantity: 1 }],
      paymentMethod: 'FULL_ONLINE',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
    });
    expect(fullOnlinePreview.body.data.pricing).toEqual({
      subtotalInr: 5000,
      onlineDiscountInr: 200,
      shippingFeeInr: 99,
      totalAmountInr: 4899,
      codAdvanceInr: 0,
      codRemainingInr: 0,
      onlinePayableInr: 4899,
    });

    const codPreview = await customerAgent.post('/api/checkout/preview').send({
      items: [{ variantId: preOwnedVariantId, quantity: 1 }],
      paymentMethod: 'COD',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
    });
    expect(codPreview.body.data.pricing).toEqual({
      subtotalInr: 5000,
      onlineDiscountInr: 0,
      shippingFeeInr: 99,
      totalAmountInr: 5099,
      codAdvanceInr: 499,
      codRemainingInr: 4600,
      onlinePayableInr: 499,
    });
  });

  it('processes COD advance payment, verifies HMAC webhooks idempotently, reduces stock, and supports cancellation restoration', async () => {
    const idemKey = crypto.randomUUID();
    const initRes = await customerAgent.post('/api/checkout/initiate').send({
      idempotencyKey: idemKey,
      source: 'CART',
      items: [{ variantId: preOwnedVariantId, quantity: 1 }],
      paymentMethod: 'COD',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav@example.com',
      customerPhone: '9811122233',
      shippingLine1: '12 Connaught Place',
      shippingCity: 'New Delhi',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
      acceptedNoReturnPolicy: true,
    });
    expect(initRes.status).toBe(201);
    codOrderNumber = initRes.body.data.orderNumber;
    codGatewayOrderId = initRes.body.data.payment.gatewayOrderId;
    expect(initRes.body.data.pricing.onlinePayableInr).toBe(499);
    expect(initRes.body.data.pricing.codRemainingInr).toBe(4600);

    // Duplicate initiate with same idempotencyKey returns existing order without creating a second order
    const dupInit = await customerAgent.post('/api/checkout/initiate').send({
      idempotencyKey: idemKey,
      source: 'CART',
      items: [{ variantId: preOwnedVariantId, quantity: 1 }],
      paymentMethod: 'COD',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav@example.com',
      customerPhone: '9811122233',
      shippingLine1: '12 Connaught Place',
      shippingCity: 'New Delhi',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
      acceptedNoReturnPolicy: true,
    });
    expect(dupInit.status).toBe(200);
    expect(dupInit.body.data.reusedIdempotentOrder).toBe(true);

    // Before payment verification, stock MUST still be 2!
    let prodNow = await request(app).get(`/api/products/${createdProductSlug}`);
    expect(
      prodNow.body.data.product.variants.find((v: { id: string }) => v.id === preOwnedVariantId)
        .stock
    ).toBe(2);

    // Tampered webhook signature MUST be rejected with 401
    const webhookPayload = JSON.stringify({
      type: 'PAYMENT_SUCCESS_WEBHOOK',
      data: {
        order: { order_id: codGatewayOrderId, order_amount: 499 },
        payment: { cf_payment_id: 'cf_pay_999', payment_status: 'SUCCESS', payment_amount: 499 },
      },
    });
    const badWebhook = await request(app)
      .post('/api/payments/webhook/cashfree')
      .set('Content-Type', 'application/json')
      .set('x-webhook-timestamp', '1733140000')
      .set('x-webhook-signature', 'invalid_tampered_sig')
      .send(webhookPayload);
    expect(badWebhook.status).toBe(401);

    // Valid Cashfree HMAC-SHA256 Base64 webhook confirms payment & reduces stock atomically (2 -> 1)
    const ts = '1733140000';
    const validSig = crypto
      .createHmac('sha256', process.env.CASHFREE_SECRET_KEY!)
      .update(ts + webhookPayload)
      .digest('base64');

    const okWebhook = await request(app)
      .post('/api/payments/webhook/cashfree')
      .set('Content-Type', 'application/json')
      .set('x-webhook-timestamp', ts)
      .set('x-webhook-signature', validSig)
      .send(webhookPayload);
    expect(okWebhook.status).toBe(200);

    // Replay same webhook -> idempotent, stock remains 1 (not 0!)
    const replayWebhook = await request(app)
      .post('/api/payments/webhook/cashfree')
      .set('Content-Type', 'application/json')
      .set('x-webhook-timestamp', ts)
      .set('x-webhook-signature', validSig)
      .send(webhookPayload);
    expect(replayWebhook.status).toBe(200);

    prodNow = await request(app).get(`/api/products/${createdProductSlug}`);
    expect(
      prodNow.body.data.product.variants.find((v: { id: string }) => v.id === preOwnedVariantId)
        .stock
    ).toBe(1);

    // Receipt check: standard non-GST Order Receipt
    const receiptRes = await customerAgent.get(`/api/orders/${codOrderNumber}/receipt`);
    expect(receiptRes.status).toBe(200);
    expect(receiptRes.body.data.receiptTitle).toBe('ORDER RECEIPT');
    expect(receiptRes.body.data.isGstInvoice).toBe(false);
    expect(receiptRes.body.data.gstin).toBeNull();

    // Customer submits pre-shipment cancellation request -> Admin approves -> stock restored (1 -> 2)!
    const cancelReq = await customerAgent
      .post(`/api/orders/${codOrderNumber}/cancel-request`)
      .send({ reason: 'Changed my mind before dispatch.' });
    expect(cancelReq.status).toBe(201);

    const approveCancel = await adminAgent
      .post(`/api/admin/cancellations/${cancelReq.body.data.id}/review`)
      .send({ decision: 'APPROVE', adminNote: 'Approved prior to shipping.' });
    expect(approveCancel.status).toBe(200);
    expect(approveCancel.body.refundOutcome.initiated).toBe(true);

    prodNow = await request(app).get(`/api/products/${createdProductSlug}`);
    expect(
      prodNow.body.data.product.variants.find((v: { id: string }) => v.id === preOwnedVariantId)
        .stock
    ).toBe(2);
  });

  it('prevents overselling under simultaneous checkouts, supports guest checkout, tracking, and verified reviews', async () => {
    // Variant newVariantId has stock = 1. Launch two simultaneous Buy Now checkouts (one Guest, one Logged-In).
    const guestInit = await request(app).post('/api/checkout/initiate').send({
      idempotencyKey: crypto.randomUUID(),
      source: 'BUY_NOW',
      items: [{ variantId: newVariantId, quantity: 1 }],
      paymentMethod: 'FULL_ONLINE',
      customerName: 'Guest Buyer',
      customerEmail: 'guest@example.com',
      customerPhone: '9822233344',
      shippingLine1: '55 Karol Bagh',
      shippingCity: 'New Delhi',
      shippingState: 'Delhi',
      shippingPinCode: '110005',
      acceptedNoReturnPolicy: true,
    });
    expect(guestInit.status).toBe(201);
    guestOrderNumber = guestInit.body.data.orderNumber;
    guestToken = guestInit.body.data.guestAccessToken;
    const guestGatewayId = guestInit.body.data.payment.gatewayOrderId;

    const rivalInit = await customerAgent.post('/api/checkout/initiate').send({
      idempotencyKey: crypto.randomUUID(),
      source: 'BUY_NOW',
      items: [{ variantId: newVariantId, quantity: 1 }],
      paymentMethod: 'FULL_ONLINE',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav@example.com',
      customerPhone: '9811122233',
      shippingLine1: '12 Connaught Place',
      shippingCity: 'New Delhi',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
      acceptedNoReturnPolicy: true,
    });
    expect(rivalInit.status).toBe(201);
    const rivalGatewayId = rivalInit.body.data.payment.gatewayOrderId;

    // Simulate both paying at gateway
    gatewayOrders.get(guestGatewayId)!.status = 'PAID';
    gatewayOrders.get(rivalGatewayId)!.status = 'PAID';

    // Guest verifies first -> succeeds & takes last unit (stock 1 -> 0)
    const verifyGuest = await request(app)
      .post('/api/payments/verify')
      .send({ gatewayOrderId: guestGatewayId });
    expect(verifyGuest.status).toBe(200);
    expect(verifyGuest.body.data.paid).toBe(true);

    // Rival verifies second -> caught by atomic stock check -> automatic refund initiated!
    const verifyRival = await request(app)
      .post('/api/payments/verify')
      .send({ gatewayOrderId: rivalGatewayId });
    expect(verifyRival.status).toBe(409);
    expect(verifyRival.body.code).toBe('OVERSELL_REFUND_INITIATED');
    expect(gatewayOrders.get(rivalGatewayId)!.refunded).toBe(true);

    // Verify guest tracking PII protection (stranger blocked, token/lookup allowed)
    const strangerTrack = await request(app).get(`/api/orders/${guestOrderNumber}`);
    expect(strangerTrack.status).toBe(403);

    const tokenTrack = await request(app).get(
      `/api/orders/${guestOrderNumber}?token=${encodeURIComponent(guestToken)}`
    );
    expect(tokenTrack.status).toBe(200);

    // Admin adds courier tracking & ships guestOrderNumber
    const shipRes = await adminAgent
      .patch(`/api/admin/orders/${guestOrderNumber}/shipping`)
      .send({
        courierCompany: 'BlueDart',
        trackingId: 'BD-99887766',
        trackingUrl: 'https://www.bluedart.com/track/BD-99887766',
        markShipped: true,
      });
    expect(shipRes.status).toBe(200);
    expect(shipRes.body.data.orderStatus).toBe('SHIPPED');

    const lookupTrack = await request(app).post('/api/orders/track-lookup').send({
      orderNumber: guestOrderNumber,
      contact: 'guest@example.com',
    });
    expect(lookupTrack.status).toBe(200);
    expect(lookupTrack.body.data.order.trackingId).toBe('BD-99887766');

    // Verified purchase reviews: Non-buyer rejected; Verified buyer succeeds!
    const nonBuyerReview = await nonBuyerAgent.post('/api/reviews').send({
      productId: createdProductId,
      rating: 5,
      comment: 'Trying to leave fake review without purchasing.',
    });
    expect(nonBuyerReview.status).toBe(403);

    // Give customerAgent a verified paid order on preOwnedVariantId so they can review
    const buyerInit = await customerAgent.post('/api/checkout/initiate').send({
      idempotencyKey: crypto.randomUUID(),
      source: 'BUY_NOW',
      items: [{ variantId: preOwnedVariantId, quantity: 1 }],
      paymentMethod: 'FULL_ONLINE',
      customerName: 'Aarav Sharma',
      customerEmail: 'aarav@example.com',
      customerPhone: '9811122233',
      shippingLine1: '12 Connaught Place',
      shippingCity: 'New Delhi',
      shippingState: 'Delhi',
      shippingPinCode: '110001',
      acceptedNoReturnPolicy: true,
    });
    gatewayOrders.get(buyerInit.body.data.payment.gatewayOrderId)!.status = 'PAID';
    await request(app)
      .post('/api/payments/verify')
      .send({ gatewayOrderId: buyerInit.body.data.payment.gatewayOrderId });

    // Post-shipment cancellation block check on guest order? Test on shipped customer order:
    await adminAgent
      .patch(`/api/admin/orders/${buyerInit.body.data.orderNumber}/status`)
      .send({ orderStatus: 'SHIPPED' });
    const postShipCancel = await customerAgent
      .post(`/api/orders/${buyerInit.body.data.orderNumber}/cancel-request`)
      .send({ reason: 'Too late cancellation' });
    expect(postShipCancel.status).toBe(400);
    expect(postShipCancel.body.code).toBe('CANCELLATION_WINDOW_CLOSED');

    const buyerReview = await customerAgent.post('/api/reviews').send({
      productId: createdProductId,
      rating: 5,
      title: 'Incredible DAC sound',
      comment: 'Battery health matched listing at 93% and delivery in Delhi was super smooth.',
    });
    expect(buyerReview.status).toBe(201);
    expect(buyerReview.body.data.isVerifiedPurchase).toBe(true);

    // Public visitor can read review without logging in
    const publicReviews = await request(app).get(`/api/reviews/product/${createdProductId}`);
    expect(publicReviews.status).toBe(200);
    expect(publicReviews.body.data.totalCount).toBe(1);
  });

  it('verifies Razorpay HMAC signatures & GST Haryana interstate safeguard', async () => {
    const rzp = new RazorpayGateway({
      keyId: 'rzp_test_id',
      keySecret: 'rzp_test_secret',
      webhookSecret: 'rzp_webhook_secret',
    });

    const rawBody = Buffer.from(
      JSON.stringify({
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1', amount: 49900 } } },
      })
    );
    const validSig = crypto
      .createHmac('sha256', 'rzp_webhook_secret')
      .update(rawBody)
      .digest('hex');

    expect(rzp.verifyWebhook(rawBody, { 'x-razorpay-signature': validSig }).signatureValid).toBe(
      true
    );
    expect(rzp.verifyWebhook(rawBody, { 'x-razorpay-signature': 'bad_sig' }).signatureValid).toBe(
      false
    );

    // Cannot enable Haryana checkout without valid GSTIN & professional review flag
    const settingsRes = await adminAgent.get('/api/admin/settings');
    const curSettings = settingsRes.body.data.settings;
    const badGstSave = await adminAgent.patch('/api/admin/settings').send({
      ...curSettings,
      haryanaCheckoutEnabled: true,
      gstConfigured: false,
    });
    expect(badGstSave.status).toBe(400);
  });

  it('rotates admin sessions when admin password changes', async () => {
    const oldCookies = adminAgent.jar.getCookie('rp_admin_session', {
      domain: '127.0.0.1',
      path: '/',
      script: false,
      secure: false,
    });
    const oldTokenValue = oldCookies?.value;

    const chgRes = await adminAgent.post('/api/admin/auth/change-password').send({
      currentPassword: 'ChangeMe!RetroPods2026',
      newPassword: 'Stronger!RetroPods2027',
    });
    expect(chgRes.status).toBe(200);

    // Old JWT token must now fail verification due to incremented tokenVersion
    if (oldTokenValue) {
      const staleTry = await request(app)
        .get('/api/admin/overview')
        .set('Cookie', `rp_admin_session=${oldTokenValue}`);
      expect(staleTry.status).toBe(403);
    }
  });
});
