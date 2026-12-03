import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireCustomerAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import { NotFoundError, asyncHandler } from '../../utils/errors.js';
import { productIncludeConfig, serializeProduct } from '../products/product.serializer.js';

export const wishlistRouter = Router();

wishlistRouter.get(
  '/',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const items = await prisma.wishlistItem.findMany({
      where: {
        userId: req.customer!.id,
        product: { status: 'PUBLISHED' },
      },
      include: {
        product: { include: productIncludeConfig },
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      success: true,
      data: items.map((item) => ({
        id: item.id,
        productId: item.productId,
        variantId: item.variantId,
        createdAt: item.createdAt,
        product: serializeProduct(item.product),
      })),
    });
  })
);

const addSchema = z.object({
  productId: z.string().min(1),
  variantId: z.string().optional().nullable(),
});

wishlistRouter.post(
  '/',
  requireCustomerAuth,
  validateBody(addSchema),
  asyncHandler(async (req, res) => {
    const { productId, variantId } = req.body as z.infer<typeof addSchema>;
    const product = await prisma.product.findFirst({
      where: { id: productId, status: 'PUBLISHED' },
    });
    if (!product) throw new NotFoundError('Product not found.');

    const saved = await prisma.wishlistItem.upsert({
      where: { userId_productId: { userId: req.customer!.id, productId } },
      update: { variantId: variantId ?? null },
      create: {
        userId: req.customer!.id,
        productId,
        variantId: variantId ?? null,
      },
    });

    res.status(201).json({ success: true, data: saved });
  })
);

const syncSchema = z.object({
  productIds: z.array(z.string().min(1)).max(50),
});

wishlistRouter.post(
  '/sync',
  requireCustomerAuth,
  validateBody(syncSchema),
  asyncHandler(async (req, res) => {
    const { productIds } = req.body as z.infer<typeof syncSchema>;
    if (productIds.length > 0) {
      const validProducts = await prisma.product.findMany({
        where: { id: { in: productIds }, status: 'PUBLISHED' },
        select: { id: true },
      });
      for (const p of validProducts) {
        await prisma.wishlistItem.upsert({
          where: { userId_productId: { userId: req.customer!.id, productId: p.id } },
          update: {},
          create: { userId: req.customer!.id, productId: p.id },
        });
      }
    }
    res.json({ success: true });
  })
);

wishlistRouter.delete(
  '/:productId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    await prisma.wishlistItem.deleteMany({
      where: { userId: req.customer!.id, productId: req.params.productId },
    });
    res.json({ success: true });
  })
);
