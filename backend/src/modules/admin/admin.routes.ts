import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getIntegrationsStatus } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { prisma } from '../../db/prisma.js';
import { dispatchOrderNotifications } from '../../integrations/notifications/notification.dispatcher.js';
import { getPaymentGateway } from '../../integrations/payments/gatewayFactory.js';
import type { GatewayProviderName } from '../../integrations/payments/types.js';
import { getMediaStorage } from '../../integrations/storage/cloudinary.storage.js';
import { requireAdminAuth } from '../../middleware/auth.js';
import { validateBody } from '../../middleware/security.js';
import {
  BadRequestError,
  ConflictError,
  NotFoundError,
  asyncHandler,
} from '../../utils/errors.js';
import { slugify } from '../../utils/slug.js';
import { productIncludeConfig, serializeProduct } from '../products/product.serializer.js';
import { buildOrderReceipt } from '../orders/receipt.helper.js';

export const adminRouter = Router();
adminRouter.use(requireAdminAuth);

// Memory-only file upload (never stores permanent product images on local server disk)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 10 },
});

const COSMETIC_VALUES = ['LIKE_NEW', 'EXCELLENT', 'GOOD', 'FAIR'] as const;

const variantInputSchema = z
  .object({
    id: z.string().optional(),
    sku: z.string().trim().min(2).max(60),
    label: z.string().trim().max(100).optional().nullable(),
    condition: z.enum(['NEW', 'PRE_OWNED']),
    storageCapacity: z.string().trim().min(1).max(40),
    color: z.string().trim().min(1).max(40),
    priceInr: z.coerce.number().int().min(1).max(500000),
    discountedPriceInr: z.coerce.number().int().min(1).max(500000).optional().nullable(),
    stock: z.coerce.number().int().min(0).max(10000),
    isActive: z.boolean().default(true),
    isDefault: z.boolean().default(false),
    batteryHealthPct: z.coerce.number().int().min(1).max(100).optional().nullable(),
    cosmeticCondition: z.enum(COSMETIC_VALUES).optional().nullable(),
    defectsOrIssues: z.string().trim().max(500).optional().nullable(),
    functionalCondition: z.string().trim().max(500).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.discountedPriceInr && val.discountedPriceInr >= val.priceInr) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountedPriceInr'],
        message: 'Discounted price must be strictly less than regular price.',
      });
    }
    if (val.condition === 'PRE_OWNED') {
      if (val.batteryHealthPct === null || val.batteryHealthPct === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['batteryHealthPct'],
          message: 'Battery health percentage is mandatory for pre-owned variants.',
        });
      }
      if (!val.cosmeticCondition) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['cosmeticCondition'],
          message: 'Cosmetic condition (Like New / Excellent / Good / Fair) is mandatory for pre-owned variants.',
        });
      }
      if (!val.defectsOrIssues || val.defectsOrIssues.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['defectsOrIssues'],
          message: 'Defects or issues disclosure is mandatory for pre-owned variants (write "None observed" if pristine).',
        });
      }
      if (!val.functionalCondition || val.functionalCondition.trim().length < 2) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['functionalCondition'],
          message: 'Functional condition report is mandatory for pre-owned variants.',
        });
      }
    }
  });

const productUpsertSchema = z.object({
  name: z.string().trim().min(2).max(140),
  slug: z.string().trim().min(2).max(160).optional(),
  categoryId: z.string().min(1),
  generation: z.string().trim().min(1).max(60),
  condition: z.enum(['NEW', 'PRE_OWNED']),
  description: z.string().trim().min(10).max(5000),
  specs: z.record(z.string(), z.string()).default({}),
  warrantyDuration: z.string().trim().min(2).max(100).default('6 Months RetroPods Warranty'),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).default('PUBLISHED'),
  isFeatured: z.boolean().default(false),
  variants: z.array(variantInputSchema).min(1, 'At least one variant is required'),
  imageUrls: z
    .array(
      z.object({
        url: z.string().url(),
        altText: z.string().max(140).optional().nullable(),
        isPrimary: z.boolean().optional(),
      })
    )
    .optional(),
});

// 1. Overview & KPIs
adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      totalProducts,
      publishedProducts,
      variants,
      orders,
      pendingCancellations,
      recentOrders,
    ] = await Promise.all([
      prisma.product.count(),
      prisma.product.count({ where: { status: 'PUBLISHED' } }),
      prisma.productVariant.findMany({
        select: { stock: true, isActive: true, product: { select: { name: true, slug: true } }, sku: true },
      }),
      prisma.order.findMany({
        select: {
          orderStatus: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmountInr: true,
          onlinePaidInr: true,
          codRemainingInr: true,
          refundedAmountInr: true,
          createdAt: true,
        },
      }),
      prisma.cancellationRequest.count({ where: { status: 'PENDING' } }),
      prisma.order.findMany({
        take: 8,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          orderNumber: true,
          customerName: true,
          orderStatus: true,
          paymentStatus: true,
          paymentMethod: true,
          totalAmountInr: true,
          onlinePaidInr: true,
          createdAt: true,
        },
      }),
    ]);

    const activeVariants = variants.filter((v) => v.isActive);
    const totalStockUnits = activeVariants.reduce((sum, v) => sum + v.stock, 0);
    const outOfStockVariants = activeVariants.filter((v) => v.stock === 0);
    const lowStockVariants = activeVariants.filter((v) => v.stock > 0 && v.stock <= 2);

    const totalOrders = orders.length;
    const pendingOrders = orders.filter((o) =>
      ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(o.orderStatus)
    ).length;
    const completedOrders = orders.filter((o) => o.orderStatus === 'DELIVERED').length;
    const confirmedOrBeyond = orders.filter(
      (o) => o.orderStatus !== 'PENDING' && o.orderStatus !== 'CANCELLED'
    );

    const grossSalesInr = confirmedOrBeyond.reduce((sum, o) => sum + o.totalAmountInr, 0);
    const collectedOnlineInr = orders.reduce(
      (sum, o) => sum + Math.max(0, o.onlinePaidInr - o.refundedAmountInr),
      0
    );
    const pendingCodCollectionInr = confirmedOrBeyond
      .filter((o) => o.paymentMethod === 'COD' && o.paymentStatus !== 'FULLY_PAID')
      .reduce((sum, o) => sum + o.codRemainingInr, 0);

    res.json({
      success: true,
      data: {
        kpis: {
          totalProducts,
          publishedProducts,
          totalOrders,
          pendingOrders,
          completedOrders,
          pendingCancellations,
          grossSalesInr,
          collectedOnlineInr,
          pendingCodCollectionInr,
          totalStockUnits,
          outOfStockCount: outOfStockVariants.length,
          lowStockCount: lowStockVariants.length,
        },
        inventoryAlerts: {
          outOfStock: outOfStockVariants.slice(0, 10),
          lowStock: lowStockVariants.slice(0, 10),
        },
        recentOrders,
        integrations: getIntegrationsStatus(),
      },
    });
  })
);

// 2. Categories Management (flexible for future accessories/categories)
adminRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: [{ displayOrder: 'asc' }, { name: 'asc' }],
    });
    res.json({ success: true, data: categories });
  })
);

const categorySchema = z.object({
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(400).default(''),
  heroTagline: z.string().trim().max(120).optional().nullable(),
  displayOrder: z.coerce.number().int().min(0).max(999).default(10),
  isActive: z.boolean().default(true),
});

adminRouter.post(
  '/categories',
  validateBody(categorySchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof categorySchema>;
    const slug = slugify(body.name);
    const category = await prisma.category.create({
      data: { ...body, slug },
    });
    res.status(201).json({ success: true, data: category });
  })
);

adminRouter.patch(
  '/categories/:id',
  validateBody(categorySchema.partial()),
  asyncHandler(async (req, res) => {
    const category = await prisma.category.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json({ success: true, data: category });
  })
);

// 3. Products & Variants CRUD
adminRouter.get(
  '/products',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim().toUpperCase() : '';

    const products = await prisma.product.findMany({
      where: {
        ...(status && status !== 'ALL' ? { status } : {}),
      },
      include: productIncludeConfig,
      orderBy: { createdAt: 'desc' },
    });

    const filtered = search
      ? products.filter((p) =>
          `${p.name} ${p.generation} ${p.category.name} ${p.variants.map((v) => v.sku).join(' ')}`
            .toLowerCase()
            .includes(search)
        )
      : products;

    res.json({ success: true, data: filtered.map(serializeProduct) });
  })
);

adminRouter.post(
  '/products',
  validateBody(productUpsertSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof productUpsertSchema>;
    const category = await prisma.category.findUnique({ where: { id: body.categoryId } });
    if (!category) throw new BadRequestError('Selected category does not exist.');

    let baseSlug = slugify(body.slug || `${body.name}-${body.generation}`);
    if (!baseSlug) baseSlug = `ipod-${Date.now()}`;
    const existingSlug = await prisma.product.findUnique({ where: { slug: baseSlug } });
    const finalSlug = existingSlug ? `${baseSlug}-${Date.now().toString(36)}` : baseSlug;

    const hasDefault = body.variants.some((v) => v.isDefault);

    const created = await prisma.product.create({
      data: {
        name: body.name,
        slug: finalSlug,
        categoryId: body.categoryId,
        generation: body.generation,
        condition: body.condition,
        description: body.description,
        specsJson: JSON.stringify(body.specs ?? {}),
        warrantyDuration: body.warrantyDuration,
        status: body.status,
        isFeatured: body.isFeatured,
        variants: {
          create: body.variants.map((v, idx) => ({
            sku: v.sku.toUpperCase(),
            label: v.label || `${v.storageCapacity} • ${v.color}`,
            condition: v.condition,
            storageCapacity: v.storageCapacity,
            color: v.color,
            priceInr: v.priceInr,
            discountedPriceInr: v.discountedPriceInr ?? null,
            stock: v.stock,
            isActive: v.isActive,
            isDefault: hasDefault ? v.isDefault : idx === 0,
            batteryHealthPct: v.condition === 'PRE_OWNED' ? v.batteryHealthPct ?? null : null,
            cosmeticCondition: v.condition === 'PRE_OWNED' ? v.cosmeticCondition ?? null : null,
            defectsOrIssues: v.condition === 'PRE_OWNED' ? v.defectsOrIssues ?? null : null,
            functionalCondition:
              v.condition === 'PRE_OWNED' ? v.functionalCondition ?? null : null,
          })),
        },
        ...(body.imageUrls && body.imageUrls.length > 0
          ? {
              images: {
                create: body.imageUrls.map((img, idx) => ({
                  url: img.url,
                  sourceType: 'EXTERNAL_URL',
                  altText: img.altText || body.name,
                  sortOrder: idx,
                  isPrimary: body.imageUrls!.some((i) => i.isPrimary)
                    ? Boolean(img.isPrimary)
                    : idx === 0,
                })),
              },
            }
          : {}),
      },
      include: productIncludeConfig,
    });

    res.status(201).json({ success: true, data: serializeProduct(created) });
  })
);

adminRouter.patch(
  '/products/:id',
  validateBody(productUpsertSchema),
  asyncHandler(async (req, res) => {
    const productId = req.params.id;
    const existing = await prisma.product.findUnique({
      where: { id: productId },
      include: { variants: true },
    });
    if (!existing) throw new NotFoundError('Product not found.');

    const body = req.body as z.infer<typeof productUpsertSchema>;
    const hasDefault = body.variants.some((v) => v.isDefault);
    const incomingIds = new Set(body.variants.map((v) => v.id).filter(Boolean) as string[]);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: productId },
        data: {
          name: body.name,
          categoryId: body.categoryId,
          generation: body.generation,
          condition: body.condition,
          description: body.description,
          specsJson: JSON.stringify(body.specs ?? {}),
          warrantyDuration: body.warrantyDuration,
          status: body.status,
          isFeatured: body.isFeatured,
        },
      });

      // Soft-archive or delete removed variants if no orders reference them
      for (const oldVar of existing.variants) {
        if (!incomingIds.has(oldVar.id)) {
          const orderRefCount = await tx.orderItem.count({ where: { variantId: oldVar.id } });
          if (orderRefCount > 0) {
            await tx.productVariant.update({
              where: { id: oldVar.id },
              data: { isActive: false, stock: 0 },
            });
          } else {
            await tx.productVariant.delete({ where: { id: oldVar.id } });
          }
        }
      }

      for (let idx = 0; idx < body.variants.length; idx++) {
        const v = body.variants[idx];
        const variantPayload = {
          sku: v.sku.toUpperCase(),
          label: v.label || `${v.storageCapacity} • ${v.color}`,
          condition: v.condition,
          storageCapacity: v.storageCapacity,
          color: v.color,
          priceInr: v.priceInr,
          discountedPriceInr: v.discountedPriceInr ?? null,
          stock: v.stock,
          isActive: v.isActive,
          isDefault: hasDefault ? v.isDefault : idx === 0,
          batteryHealthPct: v.condition === 'PRE_OWNED' ? v.batteryHealthPct ?? null : null,
          cosmeticCondition: v.condition === 'PRE_OWNED' ? v.cosmeticCondition ?? null : null,
          defectsOrIssues: v.condition === 'PRE_OWNED' ? v.defectsOrIssues ?? null : null,
          functionalCondition: v.condition === 'PRE_OWNED' ? v.functionalCondition ?? null : null,
        };

        if (v.id && existing.variants.some((ov) => ov.id === v.id)) {
          await tx.productVariant.update({ where: { id: v.id }, data: variantPayload });
        } else {
          await tx.productVariant.create({ data: { productId, ...variantPayload } });
        }
      }

      return tx.product.findUniqueOrThrow({
        where: { id: productId },
        include: productIncludeConfig,
      });
    });

    res.json({ success: true, data: serializeProduct(updated) });
  })
);

adminRouter.patch(
  '/products/:id/status',
  validateBody(z.object({ status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']) })),
  asyncHandler(async (req, res) => {
    const updated = await prisma.product.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
      include: productIncludeConfig,
    });
    res.json({ success: true, data: serializeProduct(updated) });
  })
);

adminRouter.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!product) throw new NotFoundError('Product not found.');

    const storage = getMediaStorage();
    for (const img of product.images) {
      if (img.publicId) {
        await storage.deleteImage(img.publicId).catch(() => {});
      }
    }

    await prisma.product.delete({ where: { id: product.id } });
    res.json({ success: true });
  })
);

// 4. Product Image Management (Cloudinary upload, URL add, reorder, primary, replace, delete)
adminRouter.post(
  '/products/:id/images/upload',
  upload.array('images', 8),
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!product) throw new NotFoundError('Product not found.');

    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) throw new BadRequestError('No image files uploaded.');

    const storage = getMediaStorage();
    const startOrder = product.images.length;
    const hasPrimary = product.images.some((i) => i.isPrimary);

    const createdImages = [];
    for (let i = 0; i < files.length; i++) {
      const f = files[i];
      const uploaded = await storage.uploadImage(f.buffer, f.originalname);
      const row = await prisma.productImage.create({
        data: {
          productId: product.id,
          url: uploaded.url,
          publicId: uploaded.publicId,
          sourceType: 'CLOUDINARY',
          altText: `${product.name} view ${startOrder + i + 1}`,
          sortOrder: startOrder + i,
          isPrimary: !hasPrimary && i === 0,
        },
      });
      createdImages.push(row);
    }

    res.status(201).json({ success: true, data: createdImages });
  })
);

adminRouter.post(
  '/products/:id/images/url',
  validateBody(
    z.object({
      url: z.string().url('Enter a valid HTTPS image URL'),
      altText: z.string().trim().max(140).optional().nullable(),
      isPrimary: z.boolean().optional().default(false),
    })
  ),
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!product) throw new NotFoundError('Product not found.');

    const makePrimary = req.body.isPrimary || product.images.length === 0;
    const image = await prisma.$transaction(async (tx) => {
      if (makePrimary) {
        await tx.productImage.updateMany({
          where: { productId: product.id },
          data: { isPrimary: false },
        });
      }
      return tx.productImage.create({
        data: {
          productId: product.id,
          url: req.body.url,
          sourceType: 'EXTERNAL_URL',
          altText: req.body.altText || product.name,
          sortOrder: product.images.length,
          isPrimary: makePrimary,
        },
      });
    });

    res.status(201).json({ success: true, data: image });
  })
);

adminRouter.patch(
  '/products/:id/images/reorder',
  validateBody(z.object({ imageIds: z.array(z.string().min(1)).min(1) })),
  asyncHandler(async (req, res) => {
    const { imageIds } = req.body as { imageIds: string[] };
    await prisma.$transaction(
      imageIds.map((id, idx) =>
        prisma.productImage.updateMany({
          where: { id, productId: req.params.id },
          data: { sortOrder: idx },
        })
      )
    );
    const images = await prisma.productImage.findMany({
      where: { productId: req.params.id },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    });
    res.json({ success: true, data: images });
  })
);

adminRouter.patch(
  '/products/:id/images/:imageId/primary',
  asyncHandler(async (req, res) => {
    const image = await prisma.productImage.findFirst({
      where: { id: req.params.imageId, productId: req.params.id },
    });
    if (!image) throw new NotFoundError('Product image not found.');

    await prisma.$transaction([
      prisma.productImage.updateMany({
        where: { productId: req.params.id },
        data: { isPrimary: false },
      }),
      prisma.productImage.update({
        where: { id: image.id },
        data: { isPrimary: true },
      }),
    ]);

    const images = await prisma.productImage.findMany({
      where: { productId: req.params.id },
      orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }],
    });
    res.json({ success: true, data: images });
  })
);

adminRouter.post(
  '/products/:id/images/:imageId/replace',
  upload.single('image'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.productImage.findFirst({
      where: { id: req.params.imageId, productId: req.params.id },
    });
    if (!existing) throw new NotFoundError('Product image not found.');

    const storage = getMediaStorage();
    let newUrl: string;
    let newPublicId: string | null = null;
    let sourceType: 'CLOUDINARY' | 'EXTERNAL_URL' = 'EXTERNAL_URL';

    if (req.file) {
      const uploaded = await storage.uploadImage(req.file.buffer, req.file.originalname);
      newUrl = uploaded.url;
      newPublicId = uploaded.publicId;
      sourceType = 'CLOUDINARY';
    } else if (typeof req.body?.url === 'string' && /^https?:\/\//i.test(req.body.url)) {
      newUrl = req.body.url;
    } else {
      throw new BadRequestError('Provide a replacement image file or valid URL.');
    }

    if (existing.publicId) {
      await storage.deleteImage(existing.publicId).catch(() => {});
    }

    const updated = await prisma.productImage.update({
      where: { id: existing.id },
      data: { url: newUrl, publicId: newPublicId, sourceType },
    });
    res.json({ success: true, data: updated });
  })
);

adminRouter.delete(
  '/products/:id/images/:imageId',
  asyncHandler(async (req, res) => {
    const existing = await prisma.productImage.findFirst({
      where: { id: req.params.imageId, productId: req.params.id },
    });
    if (!existing) throw new NotFoundError('Product image not found.');

    if (existing.publicId) {
      await getMediaStorage().deleteImage(existing.publicId).catch(() => {});
    }

    await prisma.productImage.delete({ where: { id: existing.id } });

    if (existing.isPrimary) {
      const nextImg = await prisma.productImage.findFirst({
        where: { productId: req.params.id },
        orderBy: { sortOrder: 'asc' },
      });
      if (nextImg) {
        await prisma.productImage.update({
          where: { id: nextImg.id },
          data: { isPrimary: true },
        });
      }
    }

    res.json({ success: true });
  })
);

// 5. Orders Management & Fulfillment
adminRouter.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const orderStatus =
      typeof req.query.orderStatus === 'string' ? req.query.orderStatus.trim().toUpperCase() : '';
    const paymentStatus =
      typeof req.query.paymentStatus === 'string' ? req.query.paymentStatus.trim().toUpperCase() : '';

    const orders = await prisma.order.findMany({
      where: {
        ...(orderStatus && orderStatus !== 'ALL' ? { orderStatus } : {}),
        ...(paymentStatus && paymentStatus !== 'ALL' ? { paymentStatus } : {}),
      },
      include: {
        items: true,
        payments: { orderBy: { createdAt: 'desc' } },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
        cancellationRequests: { orderBy: { createdAt: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filtered = search
      ? orders.filter((o) =>
          `${o.orderNumber} ${o.customerName} ${o.customerEmail} ${o.customerPhone} ${o.shippingPinCode}`
            .toLowerCase()
            .includes(search)
        )
      : orders;

    res.json({ success: true, data: filtered });
  })
);

adminRouter.get(
  '/orders/:orderNumber/receipt',
  asyncHandler(async (req, res) => {
    const receipt = await buildOrderReceipt(req.params.orderNumber);
    res.json({ success: true, data: receipt });
  })
);

adminRouter.patch(
  '/orders/:orderNumber/status',
  validateBody(
    z.object({
      orderStatus: z.enum([
        'PENDING',
        'CONFIRMED',
        'PROCESSING',
        'SHIPPED',
        'OUT_FOR_DELIVERY',
        'DELIVERED',
        'CANCELLED',
      ]),
      note: z.string().trim().max(300).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
      include: { items: true },
    });
    if (!order) throw new NotFoundError('Order not found.');

    const { orderStatus, note } = req.body as { orderStatus: string; note?: string };
    if (
      orderStatus === 'CANCELLED' &&
      ['SHIPPED', 'OUT_FOR_DELIVERY', 'DELIVERED'].includes(order.orderStatus)
    ) {
      throw new BadRequestError(
        `Order ${order.orderNumber} is already ${order.orderStatus}; cancellation is only allowed before shipping.`
      );
    }
    const now = new Date();

    const updated = await prisma.$transaction(async (tx) => {
      if (orderStatus === 'CANCELLED' && order.stockDeducted && !order.stockRestored) {
        for (const item of order.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }
          if (item.productId) {
            const prod = await tx.product.findUnique({ where: { id: item.productId } });
            if (prod) {
              await tx.product.update({
                where: { id: prod.id },
                data: { salesCount: Math.max(0, prod.salesCount - item.quantity) },
              });
            }
          }
        }
      }

      const nextPaymentStatus =
        orderStatus === 'DELIVERED' && order.paymentMethod === 'COD'
          ? 'FULLY_PAID'
          : orderStatus === 'SHIPPED' &&
              order.paymentMethod === 'COD' &&
              order.paymentStatus === 'ADVANCE_PAID'
            ? 'COD_BALANCE_PENDING'
            : order.paymentStatus;

      return tx.order.update({
        where: { id: order.id },
        data: {
          orderStatus,
          paymentStatus: nextPaymentStatus,
          ...(orderStatus === 'SHIPPED' && !order.shippedAt ? { shippedAt: now } : {}),
          ...(orderStatus === 'DELIVERED' ? { deliveredAt: now } : {}),
          ...(orderStatus === 'CANCELLED'
            ? {
                cancelledAt: now,
                ...(order.stockDeducted && !order.stockRestored ? { stockRestored: true } : {}),
              }
            : {}),
          timelineEvents: {
            create: {
              status: orderStatus,
              title: `Order marked ${orderStatus.replace(/_/g, ' ')}`,
              description: note || `Updated by administrator (${req.admin!.email}).`,
              createdBy: 'ADMIN',
            },
          },
        },
        include: {
          items: true,
          payments: true,
          timelineEvents: { orderBy: { createdAt: 'asc' } },
          cancellationRequests: true,
        },
      });
    });

    if (orderStatus === 'SHIPPED') {
      dispatchOrderNotifications('ORDER_SHIPPED', updated).catch(() => {});
    } else if (orderStatus === 'DELIVERED') {
      dispatchOrderNotifications('ORDER_DELIVERED', updated).catch(() => {});
    }

    res.json({ success: true, data: updated });
  })
);

adminRouter.patch(
  '/orders/:orderNumber/shipping',
  validateBody(
    z.object({
      courierCompany: z.string().trim().min(2).max(80),
      trackingId: z.string().trim().min(2).max(100),
      trackingUrl: z.string().trim().url('Enter a valid courier tracking URL').optional().nullable(),
      shippedAt: z.string().optional(),
      markShipped: z.boolean().default(true),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
    });
    if (!order) throw new NotFoundError('Order not found.');
    if (order.orderStatus === 'CANCELLED') {
      throw new BadRequestError('Cannot ship a cancelled order.');
    }

    const body = req.body as {
      courierCompany: string;
      trackingId: string;
      trackingUrl?: string | null;
      shippedAt?: string;
      markShipped: boolean;
    };

    const shipDate = body.shippedAt ? new Date(body.shippedAt) : new Date();
    const nextStatus = body.markShipped ? 'SHIPPED' : order.orderStatus;
    const nextPayStatus =
      body.markShipped && order.paymentMethod === 'COD' && order.paymentStatus === 'ADVANCE_PAID'
        ? 'COD_BALANCE_PENDING'
        : order.paymentStatus;

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        courierCompany: body.courierCompany,
        trackingId: body.trackingId,
        trackingUrl: body.trackingUrl || null,
        shippedAt: shipDate,
        orderStatus: nextStatus,
        paymentStatus: nextPayStatus,
        timelineEvents: {
          create: {
            status: nextStatus,
            title: 'Courier Tracking Assigned',
            description: `Dispatched via ${body.courierCompany} (Tracking ID: ${body.trackingId})`,
            createdBy: 'ADMIN',
          },
        },
      },
      include: {
        items: true,
        payments: true,
        timelineEvents: { orderBy: { createdAt: 'asc' } },
        cancellationRequests: true,
      },
    });

    if (nextStatus === 'SHIPPED') {
      dispatchOrderNotifications('ORDER_SHIPPED', updated).catch(() => {});
    }

    res.json({ success: true, data: updated });
  })
);

adminRouter.patch(
  '/orders/:orderNumber/payment-status',
  validateBody(
    z.object({
      paymentStatus: z.enum([
        'PENDING',
        'ADVANCE_PAID',
        'FULLY_PAID',
        'COD_BALANCE_PENDING',
        'REFUNDED',
        'PARTIALLY_REFUNDED',
      ]),
      note: z.string().trim().max(300).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { orderNumber: req.params.orderNumber.toUpperCase() },
    });
    if (!order) throw new NotFoundError('Order not found.');

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        paymentStatus: req.body.paymentStatus,
        timelineEvents: {
          create: {
            status: order.orderStatus,
            title: `Payment Status: ${req.body.paymentStatus.replace(/_/g, ' ')}`,
            description: req.body.note || 'Updated by admin.',
            createdBy: 'ADMIN',
          },
        },
      },
    });

    res.json({ success: true, data: updated });
  })
);

// 6. Cancellation Requests Review & Inventory Restoration + Gateway Refund
adminRouter.get(
  '/cancellations',
  asyncHandler(async (_req, res) => {
    const list = await prisma.cancellationRequest.findMany({
      include: {
        order: {
          include: {
            items: true,
            payments: true,
          },
        },
        user: { select: { name: true, email: true, phone: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ success: true, data: list });
  })
);

adminRouter.post(
  '/cancellations/:id/review',
  validateBody(
    z.object({
      decision: z.enum(['APPROVE', 'REJECT']),
      adminNote: z.string().trim().max(400).optional(),
      refundAmountInr: z.coerce.number().int().min(0).optional(),
    })
  ),
  asyncHandler(async (req, res) => {
    const requestRow = await prisma.cancellationRequest.findUnique({
      where: { id: req.params.id },
      include: {
        order: {
          include: { items: true, payments: { where: { status: 'CAPTURED' } } },
        },
      },
    });

    if (!requestRow) throw new NotFoundError('Cancellation request not found.');
    if (requestRow.status !== 'PENDING') {
      throw new ConflictError('This cancellation request has already been reviewed.');
    }

    const { decision, adminNote, refundAmountInr } = req.body as {
      decision: 'APPROVE' | 'REJECT';
      adminNote?: string;
      refundAmountInr?: number;
    };

    if (decision === 'REJECT') {
      const updated = await prisma.$transaction(async (tx) => {
        const reqUpd = await tx.cancellationRequest.update({
          where: { id: requestRow.id },
          data: {
            status: 'REJECTED',
            adminNote: adminNote || 'Cancellation request declined.',
            reviewedByAdminId: req.admin!.id,
            reviewedAt: new Date(),
          },
        });
        await tx.orderTimelineEvent.create({
          data: {
            orderId: requestRow.orderId,
            status: requestRow.order.orderStatus,
            title: 'Cancellation Request Rejected',
            description: adminNote || 'Order will continue processing.',
            createdBy: 'ADMIN',
          },
        });
        return reqUpd;
      });

      dispatchOrderNotifications(
        'CANCELLATION_UPDATED',
        requestRow.order,
        `Rejected: ${adminNote || 'Order remains active.'}`
      ).catch(() => {});

      return res.json({ success: true, data: updated });
    }

    // APPROVE cancellation — strictly only before shipping!
    const order = requestRow.order;
    if (!['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.orderStatus)) {
      throw new BadRequestError(
        `Order ${order.orderNumber} is already ${order.orderStatus}; pre-shipment cancellation is no longer possible.`,
        'CANNOT_CANCEL_SHIPPED_ORDER'
      );
    }

    // Attempt gateway refund if funds were captured online and refund amount > 0
    const targetRefundInr =
      refundAmountInr !== undefined ? Math.min(refundAmountInr, order.onlinePaidInr) : order.onlinePaidInr;

    const capturedPayment = order.payments[0];
    let refundOutcome: {
      initiated: boolean;
      refundId?: string;
      message: string;
    } = { initiated: false, message: 'No online funds captured.' };

    if (targetRefundInr > 0 && capturedPayment && capturedPayment.gatewayOrderId) {
      const gateway = getPaymentGateway(capturedPayment.provider as GatewayProviderName);
      refundOutcome = await gateway.initiateRefund({
        gatewayOrderId: capturedPayment.gatewayOrderId,
        gatewayPaymentId: capturedPayment.gatewayPaymentId,
        amountInr: targetRefundInr,
        refundReference: `REF_${order.orderNumber}_${Date.now().toString(36).toUpperCase()}`,
        reason: adminNote || `Approved cancellation: ${requestRow.reason}`,
      });
    }

    const approved = await prisma.$transaction(async (tx) => {
      // Restore inventory atomically if stock had been deducted
      if (order.stockDeducted && !order.stockRestored) {
        for (const item of order.items) {
          if (item.variantId) {
            await tx.productVariant.update({
              where: { id: item.variantId },
              data: { stock: { increment: item.quantity } },
            });
          }
          if (item.productId) {
            const p = await tx.product.findUnique({ where: { id: item.productId } });
            if (p) {
              await tx.product.update({
                where: { id: p.id },
                data: { salesCount: Math.max(0, p.salesCount - item.quantity) },
              });
            }
          }
        }
      }

      const isPartialRefund =
        refundOutcome.initiated && targetRefundInr > 0 && targetRefundInr < order.onlinePaidInr;
      const nextPayStatus =
        refundOutcome.initiated && targetRefundInr > 0
          ? isPartialRefund
            ? 'PARTIALLY_REFUNDED'
            : 'REFUNDED'
          : order.paymentStatus;

      if (capturedPayment && refundOutcome.initiated && targetRefundInr > 0) {
        await tx.paymentTransaction.update({
          where: { id: capturedPayment.id },
          data: {
            status: isPartialRefund ? 'PARTIALLY_REFUNDED' : 'REFUNDED',
            refundId: refundOutcome.refundId ?? null,
            refundAmountInr: targetRefundInr,
          },
        });
      }

      await tx.order.update({
        where: { id: order.id },
        data: {
          orderStatus: 'CANCELLED',
          paymentStatus: nextPayStatus,
          stockRestored: order.stockDeducted ? true : order.stockRestored,
          refundedAmountInr: refundOutcome.initiated ? targetRefundInr : 0,
          cancelledAt: new Date(),
        },
      });

      const updatedReq = await tx.cancellationRequest.update({
        where: { id: requestRow.id },
        data: {
          status: 'APPROVED',
          adminNote: adminNote || 'Cancellation approved and stock restored.',
          refundProcessed: refundOutcome.initiated,
          refundReference: refundOutcome.refundId ?? null,
          reviewedByAdminId: req.admin!.id,
          reviewedAt: new Date(),
        },
      });

      await tx.orderTimelineEvent.create({
        data: {
          orderId: order.id,
          status: 'CANCELLED',
          title: 'Order Cancelled & Stock Restored',
          description:
            targetRefundInr > 0
              ? `Approved by admin. Refund ₹${targetRefundInr}: ${refundOutcome.message}`
              : 'Approved by admin. Inventory restored.',
          createdBy: 'ADMIN',
        },
      });

      return updatedReq;
    });

    dispatchOrderNotifications(
      'CANCELLATION_UPDATED',
      order,
      `Approved: Order cancelled and inventory restored. ${refundOutcome.message}`
    ).catch(() => {});

    logger.info('Order cancellation approved by admin', {
      orderNumber: order.orderNumber,
      refundInitiated: refundOutcome.initiated,
    });

    res.json({
      success: true,
      data: approved,
      refundOutcome,
    });
  })
);

// 7. Store Settings & GST Configuration
adminRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await prisma.storeSettings.findUnique({ where: { id: 'default' } });
    res.json({
      success: true,
      data: {
        settings,
        integrations: getIntegrationsStatus(),
      },
    });
  })
);

const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;

const updateSettingsSchema = z
  .object({
    storeName: z.string().trim().min(2).max(80),
    tagline: z.string().trim().min(2).max(160),
    supportEmail: z.string().trim().email(),
    whatsappNumber: z.string().trim().min(10).max(20),
    warehouseCity: z.string().trim().min(2).max(60),
    warehouseAddress: z.string().trim().min(4).max(200),
    codAdvanceInr: z.coerce.number().int().min(1).max(50000),
    fullPaymentDiscountInr: z.coerce.number().int().min(0).max(10000),
    shippingFeeInr: z.coerce.number().int().min(0).max(5000),
    announcementBanner: z.string().trim().max(240).optional().nullable(),
    announcementActive: z.boolean(),
    delhiCheckoutEnabled: z.boolean(),
    haryanaVisible: z.boolean(),
    haryanaCheckoutEnabled: z.boolean(),
    gstConfigured: z.boolean(),
    gstin: z.string().trim().toUpperCase().optional().nullable(),
    gstLegalName: z.string().trim().max(120).optional().nullable(),
    gstRegisteredState: z.string().trim().max(60).optional().nullable(),
    gstProfessionalReviewed: z.boolean(),
    noReturnPolicySummary: z.string().trim().min(10).max(1000),
    cancellationPolicySummary: z.string().trim().min(10).max(1000),
    shippingPolicySummary: z.string().trim().min(10).max(1000),
  })
  .superRefine((val, ctx) => {
    if (val.gstConfigured || val.haryanaCheckoutEnabled) {
      if (!val.gstin || !gstinRegex.test(val.gstin)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gstin'],
          message: 'A valid 15-character Indian GSTIN is required before enabling GST or Haryana interstate checkout.',
        });
      }
      if (!val.gstLegalName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['gstLegalName'],
          message: 'Registered legal business name is required with GSTIN.',
        });
      }
    }
    if (val.haryanaCheckoutEnabled && (!val.gstConfigured || !val.gstProfessionalReviewed)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['haryanaCheckoutEnabled'],
        message:
          'Interstate Haryana checkout requires GST configuration AND confirmation that a tax professional reviewed interstate compliance.',
      });
    }
  });

adminRouter.patch(
  '/settings',
  validateBody(updateSettingsSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as z.infer<typeof updateSettingsSchema>;
    const updated = await prisma.storeSettings.update({
      where: { id: 'default' },
      data: {
        ...body,
        announcementBanner: body.announcementBanner || null,
        gstin: body.gstin || null,
        gstLegalName: body.gstLegalName || null,
        gstRegisteredState: body.gstRegisteredState || null,
      },
    });
    res.json({ success: true, data: updated });
  })
);

// 8. Notification Logs Viewer
adminRouter.get(
  '/notifications',
  asyncHandler(async (_req, res) => {
    const logs = await prisma.notificationLog.findMany({
      include: { order: { select: { orderNumber: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ success: true, data: logs });
  })
);
