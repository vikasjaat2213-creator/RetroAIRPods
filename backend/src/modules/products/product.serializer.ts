import { getEffectiveVariantPrice } from '../../utils/pricing.js';

export interface ProductWithRelations {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  generation: string;
  condition: string;
  description: string;
  specsJson: string;
  warrantyDuration: string;
  status: string;
  isFeatured: boolean;
  salesCount: number;
  viewCount: number;
  createdAt: Date;
  updatedAt: Date;
  category: {
    id: string;
    name: string;
    slug: string;
  };
  variants: Array<{
    id: string;
    productId: string;
    sku: string;
    label: string | null;
    condition: string;
    storageCapacity: string;
    color: string;
    priceInr: number;
    discountedPriceInr: number | null;
    stock: number;
    isActive: boolean;
    isDefault: boolean;
    batteryHealthPct: number | null;
    cosmeticCondition: string | null;
    defectsOrIssues: string | null;
    functionalCondition: string | null;
  }>;
  images: Array<{
    id: string;
    productId: string;
    variantId: string | null;
    url: string;
    publicId: string | null;
    sourceType: string;
    altText: string | null;
    sortOrder: number;
    isPrimary: boolean;
  }>;
  reviews?: Array<{ rating: number }>;
}

export function serializeProduct(product: ProductWithRelations) {
  let specs: Record<string, string> = {};
  try {
    specs = JSON.parse(product.specsJson || '{}') as Record<string, string>;
  } catch {
    specs = {};
  }

  const activeVariants = product.variants.filter((v) => v.isActive);
  const effectiveList = activeVariants.length > 0 ? activeVariants : product.variants;
  const effectivePrices = effectiveList.map((v) => getEffectiveVariantPrice(v));
  const originalPrices = effectiveList.map((v) => v.priceInr);
  const totalStock = activeVariants.reduce((sum, v) => sum + v.stock, 0);

  const sortedImages = [...product.images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  const primaryImage = sortedImages[0] ?? null;

  const reviewRatings = product.reviews ?? [];
  const reviewCount = reviewRatings.length;
  const averageRating =
    reviewCount > 0
      ? Number((reviewRatings.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(1))
      : 0;

  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    category: product.category,
    categoryId: product.categoryId,
    generation: product.generation,
    condition: product.condition,
    description: product.description,
    specs,
    warrantyDuration: product.warrantyDuration,
    status: product.status,
    isFeatured: product.isFeatured,
    salesCount: product.salesCount,
    viewCount: product.viewCount,
    totalStock,
    inStock: totalStock > 0,
    minEffectivePriceInr: effectivePrices.length ? Math.min(...effectivePrices) : 0,
    maxEffectivePriceInr: effectivePrices.length ? Math.max(...effectivePrices) : 0,
    minOriginalPriceInr: originalPrices.length ? Math.min(...originalPrices) : 0,
    primaryImage,
    images: sortedImages,
    variants: product.variants.map((v) => ({
      ...v,
      effectivePriceInr: getEffectiveVariantPrice(v),
    })),
    averageRating,
    reviewCount,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

export const productIncludeConfig = {
  category: { select: { id: true, name: true, slug: true } },
  variants: { orderBy: [{ isDefault: 'desc' as const }, { priceInr: 'asc' as const }] },
  images: { orderBy: [{ isPrimary: 'desc' as const }, { sortOrder: 'asc' as const }] },
  reviews: { select: { rating: true } },
};
