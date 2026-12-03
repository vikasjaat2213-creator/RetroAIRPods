import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../../db/prisma.js';
import { requireCustomerAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import { BadRequestError, NotFoundError, asyncHandler } from '../../utils/errors.js';
import { getEffectiveVariantPrice } from '../../utils/pricing.js';

export const cartRouter = Router();

async function fetchFormattedCart(userId: string) {
  const rows = await prisma.cartItem.findMany({
    where: { userId },
    include: {
      variant: {
        include: {
          product: {
            include: {
              category: { select: { id: true, name: true, slug: true } },
              images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }] },
            },
          },
        },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return rows
    .filter((r) => r.variant.isActive && r.variant.product.status === 'PUBLISHED')
    .map((r) => {
      const unitPriceInr = getEffectiveVariantPrice(r.variant);
      const imageUrl = r.variant.product.images[0]?.url ?? null;
      return {
        id: r.id,
        variantId: r.variantId,
        productId: r.variant.productId,
        productName: r.variant.product.name,
        slug: r.variant.product.slug,
        categoryName: r.variant.product.category.name,
        generation: r.variant.product.generation,
        condition: r.variant.condition,
        storageCapacity: r.variant.storageCapacity,
        color: r.variant.color,
        batteryHealthPct: r.variant.batteryHealthPct,
        cosmeticCondition: r.variant.cosmeticCondition,
        unitPriceInr,
        originalPriceInr: r.variant.priceInr,
        quantity: r.quantity,
        lineTotalInr: unitPriceInr * r.quantity,
        availableStock: r.variant.stock,
        inStock: r.variant.stock > 0,
        imageUrl,
      };
    });
}

cartRouter.get(
  '/',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    const items = await fetchFormattedCart(req.customer!.id);
    res.json({ success: true, data: { items } });
  })
);

const addItemSchema = z.object({
  variantId: z.string().min(1),
  quantity: z.coerce.number().int().min(1).max(10).default(1),
});

cartRouter.post(
  '/items',
  requireCustomerAuth,
  validateBody(addItemSchema),
  asyncHandler(async (req, res) => {
    const { variantId, quantity } = req.body as z.infer<typeof addItemSchema>;
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });

    if (!variant || !variant.isActive || variant.product.status !== 'PUBLISHED') {
      throw new NotFoundError('Selected iPod variant is unavailable.');
    }
    if (variant.stock <= 0) {
      throw new BadRequestError('This item is currently out of stock.', 'OUT_OF_STOCK');
    }

    const existing = await prisma.cartItem.findUnique({
      where: { userId_variantId: { userId: req.customer!.id, variantId } },
    });
    const desiredQty = (existing?.quantity ?? 0) + quantity;
    if (desiredQty > variant.stock) {
      throw new BadRequestError(
        `Only ${variant.stock} unit(s) available in stock for this configuration.`,
        'INSUFFICIENT_STOCK'
      );
    }

    await prisma.cartItem.upsert({
      where: { userId_variantId: { userId: req.customer!.id, variantId } },
      update: { quantity: desiredQty },
      create: { userId: req.customer!.id, variantId, quantity: desiredQty },
    });

    const items = await fetchFormattedCart(req.customer!.id);
    res.status(201).json({ success: true, data: { items } });
  })
);

const updateQtySchema = z.object({
  quantity: z.coerce.number().int().min(1).max(10),
});

cartRouter.patch(
  '/items/:variantId',
  requireCustomerAuth,
  validateBody(updateQtySchema),
  asyncHandler(async (req, res) => {
    const { variantId } = req.params;
    const { quantity } = req.body as z.infer<typeof updateQtySchema>;
    const variant = await prisma.productVariant.findUnique({
      where: { id: variantId },
      include: { product: true },
    });
    if (!variant || !variant.isActive || variant.product.status !== 'PUBLISHED') {
      throw new NotFoundError('Variant not found.');
    }
    if (quantity > variant.stock) {
      throw new BadRequestError(
        `Only ${variant.stock} unit(s) available in stock.`,
        'INSUFFICIENT_STOCK'
      );
    }

    await prisma.cartItem.update({
      where: { userId_variantId: { userId: req.customer!.id, variantId } },
      data: { quantity },
    });

    const items = await fetchFormattedCart(req.customer!.id);
    res.json({ success: true, data: { items } });
  })
);

cartRouter.delete(
  '/items/:variantId',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    await prisma.cartItem.deleteMany({
      where: { userId: req.customer!.id, variantId: req.params.variantId },
    });
    const items = await fetchFormattedCart(req.customer!.id);
    res.json({ success: true, data: { items } });
  })
);

const syncCartSchema = z.object({
  items: z
    .array(
      z.object({
        variantId: z.string().min(1),
        quantity: z.coerce.number().int().min(1).max(10),
      })
    )
    .max(30),
});

cartRouter.post(
  '/sync',
  requireCustomerAuth,
  validateBody(syncCartSchema),
  asyncHandler(async (req, res) => {
    const { items } = req.body as z.infer<typeof syncCartSchema>;
    for (const row of items) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: row.variantId },
        include: { product: true },
      });
      if (!variant || !variant.isActive || variant.product.status !== 'PUBLISHED' || variant.stock <= 0) {
        continue;
      }
      const existing = await prisma.cartItem.findUnique({
        where: { userId_variantId: { userId: req.customer!.id, variantId: row.variantId } },
      });
      const clampedQty = Math.min((existing?.quantity ?? 0) + row.quantity, variant.stock);
      if (clampedQty > 0) {
        await prisma.cartItem.upsert({
          where: { userId_variantId: { userId: req.customer!.id, variantId: row.variantId } },
          update: { quantity: clampedQty },
          create: { userId: req.customer!.id, variantId: row.variantId, quantity: clampedQty },
        });
      }
    }
    const merged = await fetchFormattedCart(req.customer!.id);
    res.json({ success: true, data: { items: merged } });
  })
);

cartRouter.delete(
  '/',
  requireCustomerAuth,
  asyncHandler(async (req, res) => {
    await prisma.cartItem.deleteMany({ where: { userId: req.customer!.id } });
    res.json({ success: true, data: { items: [] } });
  })
);
