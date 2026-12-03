import { env } from '../../config/env.js';

export interface ShipmentCreateInput {
  orderNumber: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  state: string;
  pinCode: string;
  paymentMethod: 'COD' | 'FULL_ONLINE';
  codCollectAmountInr: number;
}

export interface ShipmentCreateResult {
  provider: 'manual' | 'shiprocket';
  courierCompany?: string;
  trackingId?: string;
  trackingUrl?: string;
  message: string;
}

export interface ShippingProvider {
  readonly name: 'manual' | 'shiprocket';
  isConfigured(): boolean;
  createShipment(input: ShipmentCreateInput): Promise<ShipmentCreateResult>;
}

export class ManualShippingProvider implements ShippingProvider {
  public readonly name = 'manual' as const;
  public isConfigured(): boolean {
    return true;
  }
  public async createShipment(input: ShipmentCreateInput): Promise<ShipmentCreateResult> {
    return {
      provider: 'manual',
      message: `Manual dispatch queued from Delhi for ${input.orderNumber}. Enter courier details in Admin Orders.`,
    };
  }
}

export class ShiprocketProvider implements ShippingProvider {
  public readonly name = 'shiprocket' as const;
  public isConfigured(): boolean {
    return Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD);
  }
  public async createShipment(_input: ShipmentCreateInput): Promise<ShipmentCreateResult> {
    if (!this.isConfigured()) {
      throw new Error('Shiprocket credentials are not configured.');
    }
    // Modular integration hook ready for Shiprocket auth/order/create/adhoc API
    throw new Error('Shiprocket automated dispatch is staged for future activation; use ManualShippingProvider.');
  }
}

export function getActiveShippingProvider(): ShippingProvider {
  return new ManualShippingProvider();
}
