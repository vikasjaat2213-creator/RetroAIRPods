export type GatewayProviderName = 'cashfree' | 'razorpay';

export interface CreateGatewayOrderInput {
  internalOrderId: string;
  orderNumber: string;
  amountInr: number;
  purpose: 'COD_ADVANCE' | 'FULL_PAYMENT';
  customer: {
    id: string;
    name: string;
    email: string;
    phone: string;
  };
  returnUrl: string;
  notifyUrl: string;
}

export interface CreateGatewayOrderResult {
  provider: GatewayProviderName;
  environment: 'sandbox' | 'live';
  gatewayOrderId: string;
  paymentSessionId?: string;
  publicKeyId?: string;
  amountInr: number;
  amountSubunit: number;
  currency: 'INR';
  rawStatus: string;
}

export interface VerifyCallbackInput {
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  signature?: string;
}

export interface GatewayVerificationResult {
  verified: boolean;
  paid: boolean;
  failed: boolean;
  gatewayOrderId: string;
  gatewayPaymentId?: string;
  amountInr?: number;
  statusText: string;
  rawSummary?: Record<string, unknown>;
}

export interface WebhookEventResult {
  signatureValid: boolean;
  eventType: 'PAYMENT_CAPTURED' | 'PAYMENT_FAILED' | 'REFUND_PROCESSED' | 'IGNORED';
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  amountInr?: number;
  refundId?: string;
  rawSummary?: Record<string, unknown>;
}

export interface RefundInput {
  gatewayOrderId: string;
  gatewayPaymentId?: string | null;
  amountInr: number;
  refundReference: string;
  reason: string;
}

export interface RefundResult {
  initiated: boolean;
  refundId?: string;
  status: string;
  message: string;
}

export interface PaymentGateway {
  readonly provider: GatewayProviderName;
  readonly environment: 'sandbox' | 'live';
  isConfigured(): boolean;
  createOrder(input: CreateGatewayOrderInput): Promise<CreateGatewayOrderResult>;
  verifyCallback(input: VerifyCallbackInput): Promise<GatewayVerificationResult>;
  verifyWebhook(rawBody: Buffer, headers: Record<string, string | string[] | undefined>): WebhookEventResult;
  initiateRefund(input: RefundInput): Promise<RefundResult>;
}
