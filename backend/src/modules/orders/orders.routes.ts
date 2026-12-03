import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { optionalCustomerAuth, requireCustomerAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  asyncHandler,
} from '../../utils/errors.js';
import { normalizeIndianPhone } from '../../utils/slug.js';
import { hashGuestToken } from '../checkout/checkout.service.js';
import { buildOrderReceipt } from './receipt.helper.js';

export const ordersRouter = Router();

const CANCELLABLE_STATUSES = new Set(['PENDING', 'CONFIRMED', 'PROCESSING']);

const orderInclude = {
  items: true,
  payments: {
    select: {
      id: true,
      provider: true,
      environment: true,
      gatewayOrderId: true,
      gatewayPaymentId: true,
      amountInr: true,
      currency: true,
      purpose: true,
      status: true,
      signatureVerified: true,
      webhookVerified: true,
      refundId: true,
      refundAmountInr: true,
      paidAt: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'desc' as const },
  },
  timelineEvents: { orderBy: { createdAt: 'asc' as const } },
  cancellationRequests: { orderBy: { createdAt: 'desc' as const } },
};

function matchesGuestToken(orderHash: string | null, providedToken?: string): boolean {
  if (!orderHash || !providedToken) return false;
  const candidate = hashGuestToken(providedToken);
  const a = Buffer.from(orderHash, 'hex');
  const b = Buffer.from(candidate, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function buildTrackingStages(order: {
  orderStatus: string;
  paymentStatus: string;
  createdAt: Date;
  shippedAt: Date | null;
  deliveredAt: Date | null;
}) {
  const stages = [
    { key: 'PENDING', label: 'Order Placed' },
    { key: 'CONFIRMED', label: 'Payment Confirmed' },
    { key: 'PROCESSING', label: 'Processing' },
    { key: 'SHIPPED', label: 'Shipped' },
    { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery' },
    { key: 'DELIVERED', label: 'Delivered' },
  ];

  const rankMap: Record<string, number> = {
    PENDING: 0,
    CONFIRMED: 1,
    PROCESSING: 2,
    SHIPPED: 3,
    OUT_FOR_DELIVERY: 4,
    DELIVERED: 5,
  };

  const isCancelled = order.orderStatus === 'CANCELLED';
  const currentRank = rankMap[order.orderStatus] ?? 0;

  return stages.map((stage, idx) => ({
    ...stage,
    completed: !isCancelled && idx <= currentRank,
    current: !isCancelled && idx === currentRank,
  }));
}

// Customer Order History
ordersRouter.get(
  '/my',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const orders = await prisma.order.findMany({
      where: { userId: req.customer!.id },
      include: orderInclude,
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: orders });
  })
);

// Guest or Customer Tracking Lookup (requires email or phone match to protect PII)
const trackLookupSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  contact: z.string().trim().min(4).max(120),
});

ordersRouter.post(
  '/track-lookup',
  validateBody(trackLookupSchema),
  asyncHandler(async (req, res) => {
    const { orderNumber, contact } = req.body as z.infer<typeof trackLookupSchema>;
    const order = await prisma.order.findUnique({
      where: { orderNumber: orderNumber.toUpperCase() },
      include: orderInclude,
    });

    if (!order) {
      throw new NotFoundError('No order found matching that order number and contact.');
    }

    const emailMatch = contact.toLowerCase() === order.customerEmail.toLowerCase();
    const normContactPhone = normalizeIndianPhone(contact);
    const phoneMatch =
      normContactPhone.length >= 10 &&
      order.customerPhone.endsWith(normContactPhone.slice(-10));

    if (!emailMatch && !phoneMatch) {
      throw new NotFoundError('No order found matching that order number and contact.');
    }

    res.json({
      success: true,
      data: {
        order,
        trackingStages: buildTrackingStages(order),
      },
    });
  })
);

// Authenticated owner or Guest with ?token=... can access full tracking & order details
ordersRouter.get(
  '/:orderNumber',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : undefined;
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
      include: orderInclude,
    });
    if (!order) throw new NotFoundError('Order not found.');

    const ownerMatch = Boolean(req.customer && order.userId === req.customer.id);
    const guestMatch = matchesGuestToken(order.guestAccessTokenHash, token);
    if (!ownerMatch && !guestMatch) {
      throw new ForbiddenError('Verification required to view this order.', 'ORDER_ACCESS_DENIED');
    }

    res.json({
      success: true,
      data: {
        order,
        trackingStages: buildTrackingStages(order),
      },
    });
  })
);

ordersRouter.get(
  '/:orderNumber/receipt',
  optionalCustomerAuth,
  asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : undefined;
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
      select: { userId: true, guestAccessTokenHash: true },
    });

    if (!order) throw new NotFoundError('Order not found.');
    const ownerMatch = Boolean(req.customer && order.userId === req.customer.id);
    const guestMatch = matchesGuestToken(order.guestAccessTokenHash, token);
    if (!ownerMatch && !guestMatch) {
      throw new ForbiddenError('Access denied for receipt.');
    }

    const receipt = await buildOrderReceipt(req.params.orderNumber);
    res.json({ success: true, data: receipt });
  })
);

const cancelRequestSchema = z.object({
  reason: z.string().trim().min(5, 'Please provide a brief cancellation reason').max(500),
});

ordersRouter.post(
  '/:orderNumber/cancel-request',
  requireCustomerAuth,
  validateBody(cancelRequestSchema),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
      include: { cancellationRequests: true },
    });

    if (!order || order.userId !== req.customer!.id) {
      throw new NotFoundError('Order not found in your account.');
    }

    if (!CANCELLABLE_STATUSES.has(order.orderStatus)) {
      throw new BadRequestError(
        `Cancellation is available only before shipping. Current order status is ${order.orderStatus}. Contact WhatsApp support for assistance.`,
        'CANCELLATION_WINDOW_CLOSED'
      );
    }

    const pendingReq = order.cancellationRequests.find((c) => c.status === 'PENDING');
    if (pendingReq) {
      throw new ConflictError('A cancellation request is already pending admin review.');
    }

    const created = await prisma.$transaction(async (tx) => {
      const reqRow = await tx.cancellationRequest.create({
        data: {
          orderId: order.id,
          userId: req.customer!.id,
          reason: req.body.reason,
          status: 'PENDING',
          refundRequested: order.onlinePaidInr > 0,
        },
      });
      await tx.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          status: order.orderStatus,
          title: 'Cancellation Requested by Customer',
          description: req.body.reason,
          createdBy: 'CUSTOMER',
        },
      });
      return reqRow;
    });

    res.status(201).json({
      success: true,
      data: created,
      message: 'Cancellation request submitted for admin review.',
    });
  })
);
