import { env } from '../../config/env.js';
import { CashfreeGateway, type FetchLike } from './cashfree.gateway.js';
import { RazorpayGateway } from './razorpay.gateway.js';
import type { GatewayProviderName, PaymentGateway } from './types.js';

let gatewayOverrides: Partial<Record<GatewayProviderName, PaymentGateway>> = {};

export function setGatewayOverride(provider: GatewayProviderName, gateway: PaymentGateway | null) {
  if (gateway === null) {
    delete gatewayOverrides[provider];
  } else {
    gatewayOverrides[provider] = gateway;
  }
}

export function getPaymentGateway(
  provider: GatewayProviderName = env.PAYMENT_GATEWAY_PROVIDER,
  fetchImpl?: FetchLike
): PaymentGateway {
  const override = gatewayOverrides[provider];
  if (override) return override;
  if (provider === 'razorpay') {
    return new RazorpayGateway({ fetchImpl });
  }
  return new CashfreeGateway({ fetchImpl });
}
