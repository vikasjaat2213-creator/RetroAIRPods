import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { ServiceUnavailableError } from '../../utils/errors.js';
import type { FetchLike } from './cashfree.gateway.js';
import type {
  CreateGatewayOrderInput,
  CreateGatewayOrderResult,
  GatewayVerificationResult,
  PaymentGateway,
  RefundInput,
  RefundResult,
  VerifyCallbackInput,
  WebhookEventResult,
} from './types.js';

export class RazorpayGateway implements PaymentGateway {
  public readonly provider = 'razorpay' as const;
  public readonly environment: 'sandbox' | 'live';
  private readonly keyId: string;
  private readonly keySecret: string;
  private readonly webhookSecret: string;
  private readonly baseUrl = 'https://api.razorpay.com/v1';
  private readonly fetchImpl: FetchLike;

  constructor(options?: {
    keyId?: string;
    keySecret?: string;
    webhookSecret?: string;
    environment?: 'sandbox' | 'live';
    fetchImpl?: FetchLike;
  }) {
    this.keyId = options?.keyId ?? env.RAZORPAY_KEY_ID;
    this.keySecret = options?.keySecret ?? env.RAZORPAY_KEY_SECRET;
    this.webhookSecret = options?.webhookSecret ?? env.RAZORPAY_WEBHOOK_SECRET;
    this.environment = options?.environment ?? env.PAYMENT_ENV;
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public isConfigured(): boolean {
    return Boolean(this.keyId && this.keySecret);
  }

  private getAuthHeaders() {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableError(
        'Razorpay credentials (RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET) are not configured in environment variables.',
        'PAYMENT_GATEWAY_NOT_CONFIGURED'
      );
    }
    const basicToken = Buffer.from(`${this.keyId}:${this.keySecret}`).toString('base64');
    return {
      'Content-Type': 'application/json',
      Authorization: `Basic ${basicToken}`,
    };
  }

  public async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const amountSubunit = Math.round(input.amountInr * 100);
    const res = await this.fetchImpl(`${this.baseUrl}/orders`, {
      method: 'POST',
      headers: this.getAuthHeaders(),
      body: JSON.stringify({
        amount: amountSubunit,
        currency: 'INR',
        receipt: input.orderNumber,
        notes: {
          internalOrderId: input.internalOrderId,
          purpose: input.purpose,
        },
      }),
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok || !data.id) {
      const errObj = data.error as Record<string, unknown> | undefined;
      throw new ServiceUnavailableError(
        `Razorpay order creation failed: ${String(errObj?.description ?? res.statusText)}`,
        'GATEWAY_ORDER_FAILED'
      );
    }

    return {
      provider: 'razorpay',
      environment: this.environment,
      gatewayOrderId: String(data.id),
      publicKeyId: this.keyId,
      amountInr: input.amountInr,
      amountSubunit,
      currency: 'INR',
      rawStatus: String(data.status ?? 'created'),
    };
  }

  public async verifyCallback(input: VerifyCallbackInput): Promise<GatewayVerificationResult> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableError(
        'Razorpay credentials are not configured.',
        'PAYMENT_GATEWAY_NOT_CONFIGURED'
      );
    }
    if (!input.gatewayPaymentId || !input.signature) {
      return {
        verified: false,
        paid: false,
        failed: false,
        gatewayOrderId: input.gatewayOrderId,
        statusText: 'MISSING_SIGNATURE_OR_PAYMENT_ID',
      };
    }

    const expectedSig = crypto
      .createHmac('sha256', this.keySecret)
      .update(`${input.gatewayOrderId}|${input.gatewayPaymentId}`)
      .digest('hex');

    const sigBuf = Buffer.from(input.signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return {
        verified: false,
        paid: false,
        failed: false,
        gatewayOrderId: input.gatewayOrderId,
        statusText: 'INVALID_SIGNATURE',
      };
    }

    // Confirm server-side with Razorpay Payments API (never trust callback parameters alone)
    const payRes = await this.fetchImpl(
      `${this.baseUrl}/payments/${encodeURIComponent(input.gatewayPaymentId)}`,
      { method: 'GET', headers: this.getAuthHeaders() }
    );
    const payData = (await payRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!payRes.ok) {
      return {
        verified: true,
        paid: false,
        failed: false,
        gatewayOrderId: input.gatewayOrderId,
        gatewayPaymentId: input.gatewayPaymentId,
        statusText: 'GATEWAY_FETCH_FAILED',
      };
    }

    const status = String(payData.status ?? '').toLowerCase();
    const orderMatches = String(payData.order_id ?? '') === input.gatewayOrderId;
    const paid = orderMatches && (status === 'captured' || status === 'authorized');

    return {
      verified: true,
      paid,
      failed: status === 'failed',
      gatewayOrderId: input.gatewayOrderId,
      gatewayPaymentId: input.gatewayPaymentId,
      amountInr:
        typeof payData.amount === 'number' ? Math.round(payData.amount / 100) : undefined,
      statusText: status.toUpperCase(),
      rawSummary: {
        status: payData.status,
        method: payData.method,
        order_id: payData.order_id,
      },
    };
  }

  public verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookEventResult {
    if (!this.webhookSecret) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }
    const rawSig = headers['x-razorpay-signature'];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    if (!signature) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }

    const expectedSig = crypto
      .createHmac('sha256', this.webhookSecret)
      .update(rawBody)
      .digest('hex');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }

    const parsed = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; amount?: number } };
        order?: { entity?: { id?: string; amount_paid?: number } };
        refund?: { entity?: { id?: string; payment_id?: string; amount?: number } };
      };
    };

    const event = String(parsed.event ?? '');
    const payEntity = parsed.payload?.payment?.entity;
    const orderEntity = parsed.payload?.order?.entity;

    if (event === 'payment.captured' || event === 'order.paid') {
      return {
        signatureValid: true,
        eventType: 'PAYMENT_CAPTURED',
        gatewayOrderId: payEntity?.order_id ?? orderEntity?.id,
        gatewayPaymentId: payEntity?.id,
        amountInr:
          typeof payEntity?.amount === 'number'
            ? Math.round(payEntity.amount / 100)
            : typeof orderEntity?.amount_paid === 'number'
              ? Math.round(orderEntity.amount_paid / 100)
              : undefined,
        rawSummary: { event, gatewayOrderId: payEntity?.order_id ?? orderEntity?.id },
      };
    }

    if (event === 'payment.failed') {
      return {
        signatureValid: true,
        eventType: 'PAYMENT_FAILED',
        gatewayOrderId: payEntity?.order_id,
        gatewayPaymentId: payEntity?.id,
        rawSummary: { event },
      };
    }

    if (event === 'refund.processed') {
      const refEntity = parsed.payload?.refund?.entity;
      return {
        signatureValid: true,
        eventType: 'REFUND_PROCESSED',
        gatewayPaymentId: refEntity?.payment_id,
        refundId: refEntity?.id,
        amountInr:
          typeof refEntity?.amount === 'number' ? Math.round(refEntity.amount / 100) : undefined,
        rawSummary: { event },
      };
    }

    return { signatureValid: true, eventType: 'IGNORED', rawSummary: { event } };
  }

  public async initiateRefund(input: RefundInput): Promise<RefundResult> {
    if (!this.isConfigured()) {
      return {
        initiated: false,
        status: 'NOT_CONFIGURED',
        message: 'Razorpay credentials not configured; refund must be processed manually.',
      };
    }
    if (!input.gatewayPaymentId) {
      return {
        initiated: false,
        status: 'MISSING_PAYMENT_ID',
        message: 'Missing Razorpay payment ID for automatic refund.',
      };
    }

    const res = await this.fetchImpl(
      `${this.baseUrl}/payments/${encodeURIComponent(input.gatewayPaymentId)}/refund`,
      {
        method: 'POST',
        headers: this.getAuthHeaders(),
        body: JSON.stringify({
          amount: Math.round(input.amountInr * 100),
          notes: { reason: input.reason.slice(0, 200), reference: input.refundReference },
        }),
      }
    );

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      const errObj = data.error as Record<string, unknown> | undefined;
      return {
        initiated: false,
        status: 'FAILED',
        message: String(errObj?.description ?? 'Razorpay refund API rejected the request.'),
      };
    }

    return {
      initiated: true,
      refundId: String(data.id ?? input.refundReference),
      status: String(data.status ?? 'processed'),
      message: 'Refund initiated via Razorpay.',
    };
  }
}
