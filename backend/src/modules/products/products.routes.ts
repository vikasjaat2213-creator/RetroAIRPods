import { Router } from 'express';
import { prisma } from '../../db/prisma.js';
import { NotFoundError, asyncHandler } from '../../utils/errors.js';
import { getEffectiveVariantPrice } from '../../utils/pricing.js';
import { productIncludeConfig, serializeProduct } from './product.serializer.js';

export const productsRouter = Router();

productsRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const categorySlug =
      typeof req.query.category === 'string' ? req.query.category.trim().toLowerCase() : '';
    const condition =
      typeof req.query.condition === 'string' ? req.query.condition.trim().toUpperCase() : '';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : null;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : null;
    const inStockOnly = req.query.inStockOnly === 'true';
    const featured = req.query.featured === 'true';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const limit = Math.min(Math.max(Number(req.query.limit) || 24, 1), 60);
    const page = Math.max(Number(req.query.page) || 1, 1);

    const products = await prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        ...(categorySlug && categorySlug !== 'all' ? { category: { slug: categorySlug } } : {}),
        ...(featured ? { isFeatured: true } : {}),
      },
      include: productIncludeConfig,
      orderBy: [{ createdAt: 'desc' }],
    });

    // Apply multi-variant aware filtering accurately (condition, price range, search, stock)
    let filtered = products.filter((p) => {
      if (search) {
        const hay = `${p.name} ${p.generation} ${p.description} ${p.category.name} ${p.variants
          .map((v) => `${v.storageCapacity} ${v.color} ${v.sku}`)
          .join(' ')}`.toLowerCase();
        if (!hay.includes(search)) return false;
      }

      const activeVars = p.variants.filter((v) => v.isActive);
      if (activeVars.length === 0) return false;

      if (condition === 'NEW' || condition === 'PRE_OWNED') {
        const hasMatchingCond = activeVars.some((v) => v.condition === condition);
        if (!hasMatchingCond) return false;
      }

      if (inStockOnly && activeVars.every((v) => v.stock <= 0)) {
        return false;
      }

      if (minPrice !== null && !Number.isNaN(minPrice)) {
        const anyAboveMin = activeVars.some((v) => getEffectiveVariantPrice(v) >= minPrice);
        if (!anyAboveMin) return false;
      }

      if (maxPrice !== null && !Number.isNaN(maxPrice)) {
        const anyBelowMax = activeVars.some((v) => getEffectiveVariantPrice(v) <= maxPrice);
        if (!anyBelowMax) return false;
      }

      return true;
    });

    const serialized = filtered.map(serializeProduct);

    serialized.sort((a, b) => {
      switch (sort) {
        case 'price_asc':
          return a.minEffectivePriceInr - b.minEffectivePriceInr;
        case 'price_desc':
          return b.minEffectivePriceInr - a.minEffectivePriceInr;
        case 'popularity':
          return b.salesCount * 10 + b.viewCount - (a.salesCount * 10 + a.viewCount);
        case 'newest':
        default:
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }
    });

    const total = serialized.length;
    const start = (page - 1) * limit;
    const paginated = serialized.slice(start, start + limit);

    res.json({
      success: true,
      data: {
        items: paginated,
        pagination: {
          total,
          page,
          limit,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
    });
  })
);

productsRouter.get(
  '/batch',
  asyncHandler(async (req, res) => {
    const idsParam = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = idsParam
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 24);

    if (ids.length === 0) {
      return res.json({ success: true, data: [] });
    }

    const products = await prisma.product.findMany({
      where: {
        id: { in: ids },
        status: 'PUBLISHED',
      },
      include: productIncludeConfig,
    });

    const byId = new Map(products.map((p) => [p.id, serializeProduct(p)]));
    const ordered = ids.map((id) => byId.get(id)).filter(Boolean);
    res.json({ success: true, data: ordered });
  })
);

productsRouter.get(
  '/:slug',
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findFirst({
      where: { slug: req.params.slug, status: 'PUBLISHED' },
      include: productIncludeConfig,
    });

    if (!product) {
      throw new NotFoundError('Product not found.');
    }

    // Best-effort view count increment
    prisma.product
      .update({ where: { id: product.id }, data: { viewCount: { increment: 1 } } })
      .catch(() => {});

    const related = await prisma.product.findMany({
      where: {
        status: 'PUBLISHED',
        NOT: { id: product.id },
        OR: [{ categoryId: product.categoryId }, { condition: product.condition }],
      },
      include: productIncludeConfig,
      orderBy: [{ salesCount: 'desc' }, { createdAt: 'desc' }],
      take: 4,
    });

    res.json({
      success: true,
      data: {
        product: serializeProduct(product),
        relatedProducts: related.map(serializeProduct),
      },
    });
  })
);
