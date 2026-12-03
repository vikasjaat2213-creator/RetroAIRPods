import crypto from 'node:crypto';
import { env } from '../../config/env.js';
import { ServiceUnavailableError } from '../../utils/errors.js';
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

export type FetchLike = typeof fetch;

export class CashfreeGateway implements PaymentGateway {
  public readonly provider = 'cashfree' as const;
  public readonly environment: 'sandbox' | 'live';
  private readonly appId: string;
  private readonly secretKey: string;
  private readonly apiVersion: string;
  private readonly baseUrl: string;
  private readonly fetchImpl: FetchLike;

  constructor(options?: {
    appId?: string;
    secretKey?: string;
    environment?: 'sandbox' | 'live';
    apiVersion?: string;
    fetchImpl?: FetchLike;
  }) {
    this.appId = options?.appId ?? env.CASHFREE_APP_ID;
    this.secretKey = options?.secretKey ?? env.CASHFREE_SECRET_KEY;
    this.environment = options?.environment ?? env.PAYMENT_ENV;
    this.apiVersion = options?.apiVersion ?? env.CASHFREE_API_VERSION;
    this.baseUrl =
      this.environment === 'live'
        ? 'https://api.cashfree.com/pg'
        : 'https://sandbox.cashfree.com/pg';
    this.fetchImpl = options?.fetchImpl ?? fetch;
  }

  public isConfigured(): boolean {
    return Boolean(this.appId && this.secretKey);
  }

  private getHeaders() {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableError(
        'Cashfree Payments credentials (CASHFREE_APP_ID and CASHFREE_SECRET_KEY) are not configured in environment variables.',
        'PAYMENT_GATEWAY_NOT_CONFIGURED'
      );
    }
    return {
      'Content-Type': 'application/json',
      'x-client-id': this.appId,
      'x-client-secret': this.secretKey,
      'x-api-version': this.apiVersion,
    };
  }

  public async createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult> {
    const gatewayOrderId = `CF_${input.orderNumber}_${Date.now().toString(36).toUpperCase()}`;
    const phoneDigits = input.customer.phone.replace(/\D/g, '').slice(-10);

    const response = await this.fetchImpl(`${this.baseUrl}/orders`, {
      method: 'POST',
      headers: this.getHeaders(),
      body: JSON.stringify({
        order_id: gatewayOrderId,
        order_amount: Number(input.amountInr.toFixed(2)),
        order_currency: 'INR',
        customer_details: {
          customer_id: input.customer.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 45),
          customer_name: input.customer.name.slice(0, 100),
          customer_email: input.customer.email,
          customer_phone: phoneDigits.length === 10 ? phoneDigits : '9999999999',
        },
        order_meta: {
          return_url: `${input.returnUrl}?order_id={order_id}`,
          notify_url: input.notifyUrl,
        },
        order_note: `RetroPods ${input.purpose} for ${input.orderNumber}`,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    if (!response.ok || !data.payment_session_id) {
      throw new ServiceUnavailableError(
        `Cashfree order creation failed: ${String(data.message ?? response.statusText)}`,
        'GATEWAY_ORDER_FAILED'
      );
    }

    return {
      provider: 'cashfree',
      environment: this.environment,
      gatewayOrderId: String(data.order_id ?? gatewayOrderId),
      paymentSessionId: String(data.payment_session_id),
      amountInr: input.amountInr,
      amountSubunit: input.amountInr * 100,
      currency: 'INR',
      rawStatus: String(data.order_status ?? 'ACTIVE'),
    };
  }

  public async verifyCallback(input: VerifyCallbackInput): Promise<GatewayVerificationResult> {
    const headers = this.getHeaders();
    const orderRes = await this.fetchImpl(
      `${this.baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}`,
      { method: 'GET', headers }
    );
    const orderData = (await orderRes.json().catch(() => ({}))) as Record<string, unknown>;
    if (!orderRes.ok) {
      return {
        verified: false,
        paid: false,
        failed: false,
        gatewayOrderId: input.gatewayOrderId,
        statusText: String(orderData.message ?? 'ORDER_FETCH_FAILED'),
      };
    }

    const orderStatus = String(orderData.order_status ?? '').toUpperCase();
    const paymentsRes = await this.fetchImpl(
      `${this.baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}/payments`,
      { method: 'GET', headers }
    );
    const paymentsList = (await paymentsRes.json().catch(() => [])) as Array<Record<string, unknown>>;
    const successfulPayment = Array.isArray(paymentsList)
      ? paymentsList.find((p) => String(p.payment_status ?? '').toUpperCase() === 'SUCCESS')
      : undefined;
    const failedPayment = Array.isArray(paymentsList)
      ? paymentsList.find((p) =>
          ['FAILED', 'USER_DROPPED', 'VOID'].includes(String(p.payment_status ?? '').toUpperCase())
        )
      : undefined;

    const paid = orderStatus === 'PAID' || Boolean(successfulPayment);
    return {
      verified: true,
      paid,
      failed: !paid && (orderStatus === 'EXPIRED' || orderStatus === 'TERMINATED' || Boolean(failedPayment)),
      gatewayOrderId: String(orderData.order_id ?? input.gatewayOrderId),
      gatewayPaymentId: successfulPayment?.cf_payment_id
        ? String(successfulPayment.cf_payment_id)
        : input.gatewayPaymentId,
      amountInr:
        typeof orderData.order_amount === 'number'
          ? Math.round(orderData.order_amount)
          : undefined,
      statusText: orderStatus,
      rawSummary: {
        order_status: orderData.order_status,
        order_amount: orderData.order_amount,
        cf_payment_id: successfulPayment?.cf_payment_id,
      },
    };
  }

  public verifyWebhook(
    rawBody: Buffer,
    headers: Record<string, string | string[] | undefined>
  ): WebhookEventResult {
    if (!this.secretKey) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }
    const rawSig = headers['x-webhook-signature'];
    const rawTs = headers['x-webhook-timestamp'];
    const signature = Array.isArray(rawSig) ? rawSig[0] : rawSig;
    const timestamp = Array.isArray(rawTs) ? rawTs[0] : rawTs;

    if (!signature || !timestamp) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }

    const signedPayload = `${timestamp}${rawBody.toString('utf8')}`;
    const expectedSig = crypto
      .createHmac('sha256', this.secretKey)
      .update(signedPayload)
      .digest('base64');

    const sigBuf = Buffer.from(signature);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return { signatureValid: false, eventType: 'IGNORED' };
    }

    const parsed = JSON.parse(rawBody.toString('utf8')) as {
      type?: string;
      data?: {
        order?: { order_id?: string; order_amount?: number };
        payment?: { cf_payment_id?: string | number; payment_status?: string; payment_amount?: number };
        refund?: { cf_refund_id?: string; refund_amount?: number; refund_status?: string };
      };
    };

    const type = String(parsed.type ?? '').toUpperCase();
    const orderId = parsed.data?.order?.order_id;
    const paymentId = parsed.data?.payment?.cf_payment_id
      ? String(parsed.data.payment.cf_payment_id)
      : undefined;
    const amountInr =
      typeof parsed.data?.payment?.payment_amount === 'number'
        ? Math.round(parsed.data.payment.payment_amount)
        : typeof parsed.data?.order?.order_amount === 'number'
          ? Math.round(parsed.data.order.order_amount)
          : undefined;

    if (type === 'PAYMENT_SUCCESS_WEBHOOK' || parsed.data?.payment?.payment_status === 'SUCCESS') {
      return {
        signatureValid: true,
        eventType: 'PAYMENT_CAPTURED',
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        amountInr,
        rawSummary: { type, orderId, paymentId, amountInr },
      };
    }

    if (type === 'PAYMENT_FAILED_WEBHOOK' || type === 'PAYMENT_USER_DROPPED_WEBHOOK') {
      return {
        signatureValid: true,
        eventType: 'PAYMENT_FAILED',
        gatewayOrderId: orderId,
        gatewayPaymentId: paymentId,
        amountInr,
        rawSummary: { type, orderId },
      };
    }

    if (type === 'REFUND_STATUS_WEBHOOK' && parsed.data?.refund?.refund_status === 'SUCCESS') {
      return {
        signatureValid: true,
        eventType: 'REFUND_PROCESSED',
        gatewayOrderId: orderId,
        refundId: parsed.data.refund.cf_refund_id,
        amountInr:
          typeof parsed.data.refund.refund_amount === 'number'
            ? Math.round(parsed.data.refund.refund_amount)
            : undefined,
        rawSummary: { type, orderId },
      };
    }

    return {
      signatureValid: true,
      eventType: 'IGNORED',
      gatewayOrderId: orderId,
      rawSummary: { type },
    };
  }

  public async initiateRefund(input: RefundInput): Promise<RefundResult> {
    if (!this.isConfigured()) {
      return {
        initiated: false,
        status: 'NOT_CONFIGURED',
        message: 'Cashfree credentials not configured; refund must be processed manually.',
      };
    }

    const res = await this.fetchImpl(
      `${this.baseUrl}/orders/${encodeURIComponent(input.gatewayOrderId)}/refunds`,
      {
        method: 'POST',
        headers: this.getHeaders(),
        body: JSON.stringify({
          refund_amount: Number(input.amountInr.toFixed(2)),
          refund_id: input.refundReference,
          refund_note: input.reason.slice(0, 240),
        }),
      }
    );

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      return {
        initiated: false,
        status: 'FAILED',
        message: String(data.message ?? 'Cashfree refund API rejected the request.'),
      };
    }

    return {
      initiated: true,
      refundId: String(data.cf_refund_id ?? input.refundReference),
      status: String(data.refund_status ?? 'PENDING'),
      message: 'Refund initiated via Cashfree Payments.',
    };
  }
}
