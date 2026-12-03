import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireCustomerAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import { ForbiddenError, NotFoundError, asyncHandler } from '../../utils/errors.js';

export const reviewsRouter = Router();

const VERIFIED_PURCHASE_ORDER_STATUSES = [
  'CONFIRMED',
  'PROCESSING',
  'SHIPPED',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
];

const VERIFIED_PURCHASE_PAYMENT_STATUSES = [
  'ADVANCE_PAID',
  'FULLY_PAID',
  'COD_BALANCE_PENDING',
];

async function findVerifiedPurchaseOrder(userId: string, productId: string) {
  return prisma.order.findFirst({
    where: {
      userId,
      orderStatus: { in: VERIFIED_PURCHASE_ORDER_STATUSES },
      paymentStatus: { in: VERIFIED_PURCHASE_PAYMENT_STATUSES },
      items: { some: { productId } },
    },
    orderBy: { createdAt: 'desc' },
    select: { id: true, orderNumber: true, orderStatus: true },
  });
}

// Public: visitors can read verified purchase reviews without logging in
reviewsRouter.get(
  '/product/:productId',
  asyncHandler(async (req, res) => {
    const reviews = await prisma.review.findMany({
      where: { productId: req.params.productId },
      include: {
        user: { select: { name: true } },
        order: { select: { orderNumber: true, createdAt: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const count = reviews.length;
    const averageRating =
      count > 0 ? Number((reviews.reduce((s, r) => s + r.rating, 0) / count).toFixed(1)) : 0;

    res.json({
      success: true,
      data: {
        averageRating,
        totalCount: count,
        reviews: reviews.map((r) => ({
          id: r.id,
          productId: r.productId,
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          reviewerName: r.user.name,
          isVerifiedPurchase: r.isVerifiedPurchase,
          createdAt: r.createdAt,
          updatedAt: r.updatedAt,
        })),
      },
    });
  })
);

reviewsRouter.get(
  '/eligibility/:productId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const [verifiedOrder, existingReview] = await Promise.all([
      findVerifiedPurchaseOrder(req.customer!.id, req.params.productId),
      prisma.review.findUnique({
        where: {
          userId_productId: { userId: req.customer!.id, productId: req.params.productId },
        },
      }),
    ]);

    res.json({
      success: true,
      data: {
        canReview: Boolean(verifiedOrder),
        verifiedOrderNumber: verifiedOrder?.orderNumber ?? null,
        existingReview,
      },
    });
  })
);

const reviewInputSchema = z.object({
  productId: z.string().min(1),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(100).optional().nullable(),
  comment: z.string().trim().min(5, 'Review comment must be at least 5 characters').max(1500),
});

reviewsRouter.post(
  '/',
  requireCustomerAuth,
  validateBody(reviewInputSchema),
  asyncHandler(async (req, res) => {
    const { productId, rating, title, comment } = req.body as z.infer<typeof reviewInputSchema>;
    const product = await prisma.product.findFirst({
      where: { id: productId, status: 'PUBLISHED' },
      select: { id: true },
    });
    if (!product) throw new NotFoundError('Product not found.');

    const verifiedOrder = await findVerifiedPurchaseOrder(req.customer!.id, productId);
    if (!verifiedOrder) {
      throw new ForbiddenError(
        'Only customers who have successfully purchased this product can submit a verified review.',
        'VERIFIED_PURCHASE_REQUIRED'
      );
    }

    // Prevents duplicate reviews per purchase/product while allowing the verified buyer to update their review
    const review = await prisma.review.upsert({
      where: {
        userId_productId: { userId: req.customer!.id, productId },
      },
      update: {
        rating,
        title: title || null,
        comment,
        orderId: verifiedOrder.id,
        isVerifiedPurchase: true,
      },
      create: {
        productId,
        userId: req.customer!.id,
        orderId: verifiedOrder.id,
        rating,
        title: title || null,
        comment,
        isVerifiedPurchase: true,
      },
      include: {
        user: { select: { name: true } },
      },
    });

    res.status(201).json({
      success: true,
      data: {
        id: review.id,
        productId: review.productId,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        reviewerName: review.user.name,
        isVerifiedPurchase: review.isVerifiedPurchase,
        createdAt: review.createdAt,
        updatedAt: review.updatedAt,
      },
    });
  })
);
