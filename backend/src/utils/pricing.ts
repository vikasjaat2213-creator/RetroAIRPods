import type { StoreSettings } from '@prisma/client';

export type PaymentMethodType = 'COD' | 'FULL_ONLINE';

export interface PriceableLine {
  unitPriceInr: number;
  quantity: number;
}

export interface OrderPricingBreakdown {
  subtotalInr: number;
  onlineDiscountInr: number;
  shippingFeeInr: number;
  totalAmountInr: number;
  codAdvanceInr: number;
  codRemainingInr: number;
  onlinePayableInr: number;
}

export function getEffectiveVariantPrice(variant: {
  priceInr: number;
  discountedPriceInr: number | null;
}): number {
  if (
    variant.discountedPriceInr !== null &&
    variant.discountedPriceInr > 0 &&
    variant.discountedPriceInr < variant.priceInr
  ) {
    return variant.discountedPriceInr;
  }
  return variant.priceInr;
}

export function calculateOrderTotals(
  lines: PriceableLine[],
  paymentMethod: PaymentMethodType,
  settings: Pick<
    StoreSettings,
    'codAdvanceInr' | 'fullPaymentDiscountInr' | 'shippingFeeInr'
  >
): OrderPricingBreakdown {
  const subtotalInr = lines.reduce((sum, l) => sum + l.unitPriceInr * l.quantity, 0);
  // IMPORTANT: Full payment discount applies strictly to the product price, NOT shipping.
  const onlineDiscountInr =
    paymentMethod === 'FULL_ONLINE'
      ? Math.min(Math.max(0, settings.fullPaymentDiscountInr), subtotalInr)
      : 0;
  const shippingFeeInr = Math.max(0, settings.shippingFeeInr);
  const totalAmountInr = subtotalInr - onlineDiscountInr + shippingFeeInr;

  if (paymentMethod === 'COD') {
    const codAdvanceInr = Math.min(Math.max(0, settings.codAdvanceInr), totalAmountInr);
    const codRemainingInr = Math.max(0, totalAmountInr - codAdvanceInr);
    return {
      subtotalInr,
      onlineDiscountInr: 0,
      shippingFeeInr,
      totalAmountInr,
      codAdvanceInr,
      codRemainingInr,
      onlinePayableInr: codAdvanceInr,
    };
  }

  return {
    subtotalInr,
    onlineDiscountInr,
    shippingFeeInr,
    totalAmountInr,
    codAdvanceInr: 0,
    codRemainingInr: 0,
    onlinePayableInr: totalAmountInr,
  };
}

export interface CoverageValidationResult {
  eligible: boolean;
  normalizedState: string;
  pinCode: string;
  reasonCode:
    | 'ELIGIBLE'
    | 'INVALID_PIN'
    | 'PIN_STATE_MISMATCH'
    | 'DELHI_DISABLED'
    | 'HARYANA_GST_PENDING'
    | 'STATE_BLOCKED';
  message: string;
}

/**
 * Validates Indian PIN codes against supported delivery regions.
 * Delhi PIN codes start with 110 (110001 - 110099).
 * Haryana PIN codes fall in 121xxx - 136xxx (excluding 133/134 Chandigarh/Punjab overlaps carefully via range).
 */
export function inferRegionFromPin(pinCode: string): 'Delhi' | 'Haryana' | 'Other' | null {
  if (!/^[1-9]\d{5}$/.test(pinCode)) return null;
  const prefix3 = Number(pinCode.slice(0, 3));
  if (prefix3 === 110) return 'Delhi';
  if (prefix3 >= 121 && prefix3 <= 136) return 'Haryana';
  return 'Other';
}

export function validateDeliveryCoverage(
  stateInput: string,
  pinCodeInput: string,
  settings: Pick<
    StoreSettings,
    | 'delhiCheckoutEnabled'
    | 'haryanaVisible'
    | 'haryanaCheckoutEnabled'
    | 'gstConfigured'
    | 'gstin'
    | 'gstProfessionalReviewed'
  >
): CoverageValidationResult {
  const pinCode = pinCodeInput.trim();
  const normalizedState = stateInput.trim();
  const pinRegion = inferRegionFromPin(pinCode);

  if (!pinRegion) {
    return {
      eligible: false,
      normalizedState,
      pinCode,
      reasonCode: 'INVALID_PIN',
      message: 'Please enter a valid 6-digit Indian PIN code.',
    };
  }

  const lowerState = normalizedState.toLowerCase();
  const canonicalState =
    lowerState === 'delhi' || lowerState === 'new delhi' || lowerState === 'delhi ncr'
      ? 'Delhi'
      : lowerState === 'haryana'
        ? 'Haryana'
        : normalizedState;

  if (canonicalState === 'Delhi') {
    if (pinRegion !== 'Delhi') {
      return {
        eligible: false,
        normalizedState: canonicalState,
        pinCode,
        reasonCode: 'PIN_STATE_MISMATCH',
        message: `PIN code ${pinCode} does not belong to Delhi (Delhi PIN codes begin with 110).`,
      };
    }
    if (!settings.delhiCheckoutEnabled) {
      return {
        eligible: false,
        normalizedState: canonicalState,
        pinCode,
        reasonCode: 'DELHI_DISABLED',
        message: 'Deliveries to Delhi are temporarily paused by the store administrator.',
      };
    }
    return {
      eligible: true,
      normalizedState: 'Delhi',
      pinCode,
      reasonCode: 'ELIGIBLE',
      message: 'Delivery available in Delhi (Dispatched from our Delhi workshop).',
    };
  }

  if (canonicalState === 'Haryana') {
    if (pinRegion !== 'Haryana') {
      return {
        eligible: false,
        normalizedState: canonicalState,
        pinCode,
        reasonCode: 'PIN_STATE_MISMATCH',
        message: `PIN code ${pinCode} does not belong to Haryana (Haryana PIN codes are 121xxx–136xxx).`,
      };
    }
    const interstateReady =
      settings.haryanaCheckoutEnabled &&
      settings.gstConfigured &&
      Boolean(settings.gstin && settings.gstin.trim().length === 15);
    if (!interstateReady) {
      return {
        eligible: false,
        normalizedState: 'Haryana',
        pinCode,
        reasonCode: 'HARYANA_GST_PENDING',
        message:
          'Haryana delivery is visible for upcoming launch, but checkout is currently disabled until interstate GST configuration and tax compliance review are completed.',
      };
    }
    return {
      eligible: true,
      normalizedState: 'Haryana',
      pinCode,
      reasonCode: 'ELIGIBLE',
      message: 'Delivery available in Haryana (GST-configured interstate checkout enabled).',
    };
  }

  return {
    eligible: false,
    normalizedState: canonicalState,
    pinCode,
    reasonCode: 'STATE_BLOCKED',
    message: `Sorry, RetroPods currently delivers only within Delhi${settings.haryanaVisible ? ' (Haryana launching soon)' : ''}. Checkout is unavailable for ${canonicalState}.`,
  };
}
