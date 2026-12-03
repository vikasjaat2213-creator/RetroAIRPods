import { Router } from 'express';
import { z } from 'zod';
import { optionalCustomerAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import { asyncHandler } from '../../utils/errors.js';
import { validateDeliveryCoverage } from '../../utils/pricing.js';
import { isValidIndianMobile } from '../../utils/slug.js';
import { initiateCheckout, validateAndPriceLines } from './checkout.service.js';

export const checkoutRouter = Router();

const lineSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(10),
});

const previewSchema = z.object({
  items: z.array(lineSchema).min(1).max(30),
  paymentMethod: z.enum(['COD', 'FULL_ONLINE']),
  shippingState: z.string().optional(),
  shippingPinCode: z.string().optional(),
});

checkoutRouter.post(
  '/preview',
  optionalCustomerAuth,
  validateBody(previewSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof previewSchema>;
    const { resolvedItems, pricing, settings } = await validateAndPriceLines(
      body.items,
      body.paymentMethod
    );

    const coverage =
      body.shippingState && body.shippingPinCode
        ? validateDeliveryCoverage(body.shippingState, body.shippingPinCode, settings)
        : null;

    res.json({
      success: true,
      data: {
        items: resolvedItems.map((i) => ({
          variantId: i.variant.id,
          productId: i.variant.productId,
          productName: i.variant.product.name,
          condition: i.variant.condition,
          storageCapacity: i.variant.storageCapacity,
          color: i.variant.color,
          batteryHealthPct: i.variant.batteryHealthPct,
          cosmeticCondition: i.variant.cosmeticCondition,
          unitPriceInr: i.unitPriceInr,
          quantity: i.quantity,
          lineTotalInr: i.lineTotalInr,
          imageUrl: i.variant.product.images[0]?.url ?? null,
        })),
        pricing,
        coverage,
        policies: {
          noReturnPolicySummary: settings.noReturnPolicySummary,
        },
      },
    });
  })
);

const initiateSchema = z.object({
  idempotencyKey: z.string().min(8).max(120),
  source: z.enum(['CART', 'BUY_NOW']).default('CART'),
  items: z.array(lineSchema).min(1).max(30),
  paymentMethod: z.enum(['COD', 'FULL_ONLINE']),
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.string().trim().email().toLowerCase(),
  customerPhone: z.string().trim().refine(isValidIndianMobile, 'Valid 10-digit Indian mobile number required'),
  shippingLine1: z.string().trim().min(4).max(150),
  shippingLine2: z.string().trim().max(150).optional().nullable(),
  shippingLandmark: z.string().trim().max(100).optional().nullable(),
  shippingCity: z.string().trim().min(2).max(60),
  shippingState: z.string().trim().min(2).max(60),
  shippingPinCode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Valid 6-digit Indian PIN code required'),
  acceptedNoReturnPolicy: z.boolean(),
  notes: z.string().trim().max(300).optional().nullable(),
  preferredProvider: z.enum(['cashfree', 'razorpay']).optional(),
});

checkoutRouter.post(
  '/initiate',
  optionalCustomerAuth,
  validateBody(initiateSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof initiateSchema>;
    const result = await initiateCheckout({
      ...body,
      userId: req.customer?.id,
    });

    res.status(result.reusedIdempotentOrder ? 200 : 201).json({
      success: true,
      data: {
        reusedIdempotentOrder: result.reusedIdempotentOrder,
        orderNumber: result.order.orderNumber,
        orderId: result.order.id,
        orderStatus: result.order.orderStatus,
        paymentStatus: result.order.paymentStatus,
        pricing: {
          subtotalInr: result.order.subtotalInr,
          onlineDiscountInr: result.order.onlineDiscountInr,
          shippingFeeInr: result.order.shippingFeeInr,
          totalAmountInr: result.order.totalAmountInr,
          codAdvanceInr: result.order.codAdvanceInr,
          codRemainingInr: result.order.codRemainingInr,
          onlinePayableInr: result.order.onlinePayableInr,
        },
        payment: result.payment,
        guestAccessToken: result.guestAccessToken,
      },
    });
  })
);
