import { BatteryCharging, Heart, Star } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatCondition, formatCosmetic, formatInr } from '../lib/format';
import type { Product } from '../types/api';

export function IpodFallbackArtwork({ name }: { name: string }) {
  return (
    <div className="w-full h-full flex flex-col items-center justify-center metallic-surface p-6 text-center">
      <div className="w-20 h-32 rounded-2xl bg-white border border-neutral-300 shadow-subtle flex flex-col items-center justify-between p-2.5">
        <div className="w-full h-11 rounded-md bg-neutral-900 flex items-center justify-center">
          <span className="text-[9px] font-mono text-brand-blue tracking-wider uppercase">iPod</span>
        </div>
        <div className="w-11 h-11 rounded-full click-wheel-ring flex items-center justify-center border border-neutral-300">
          <div className="w-3.5 h-3.5 rounded-full bg-white border border-neutral-300" />
        </div>
      </div>
      <span className="mt-2 text-[11px] font-medium text-neutral-500 truncate max-w-full">
        {name}
      </span>
    </div>
  );
}

export function ProductCard({ product }: { product: Product }) {
  const { isWishlisted, toggleWishlist } = useStore();
  const wishlisted = isWishlisted(product.id);
  const defaultVariant =
    product.variants.find((v) => v.isDefault && v.isActive) ??
    product.variants.find((v) => v.isActive) ??
    product.variants[0];

  const hasDiscount =
    product.minEffectivePriceInr > 0 && product.minEffectivePriceInr < product.minOriginalPriceInr;

  const handleWish = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleWishlist(product.id, defaultVariant?.id);
  };

  return (
    <Link
      to={`/product/${product.slug}`}
      className="group relative flex flex-col rounded-2xl bg-white border border-neutral-200/90 hover:border-neutral-300 shadow-subtle hover:shadow-elevated transition-all duration-300 overflow-hidden"
    >
      <div className="relative aspect-[4/3] bg-brand-metallic overflow-hidden">
        {product.primaryImage ? (
          <img
            src={product.primaryImage.url}
            alt={product.primaryImage.altText || product.name}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-500"
            loading="lazy"
          />
        ) : (
          <IpodFallbackArtwork name={product.name} />
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
          <span
            className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase ${
              product.condition === 'NEW'
                ? 'bg-brand-blue text-white'
                : 'bg-brand-black/90 text-white'
            }`}
          >
            {formatCondition(product.condition)}
          </span>
          {!product.inStock && (
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tracking-wide uppercase bg-red-600 text-white">
              OUT OF STOCK
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleWish}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
          className="absolute top-3 right-3 p-2 rounded-full bg-white/90 hover:bg-white border border-neutral-200 shadow-sm transition-transform active:scale-95"
        >
          <Heart
            className={`w-4 h-4 ${
              wishlisted ? 'fill-brand-orange text-brand-orange' : 'text-neutral-700'
            }`}
          />
        </button>
      </div>

      <div className="p-4 flex flex-col flex-1 justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-neutral-500">
            <span className="font-medium">{product.category.name}</span>
            <span>{product.generation}</span>
          </div>
          <h3 className="mt-1 font-semibold text-base text-brand-black group-hover:text-brand-blue transition-colors line-clamp-2">
            {product.name}
          </h3>

          {defaultVariant && defaultVariant.condition === 'PRE_OWNED' && (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px]">
              {defaultVariant.batteryHealthPct !== null && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 font-medium border border-emerald-200/70">
                  <BatteryCharging className="w-3 h-3" />
                  {defaultVariant.batteryHealthPct}% Battery
                </span>
              )}
              {defaultVariant.cosmeticCondition && (
                <span className="px-2 py-0.5 rounded-md bg-brand-orange-soft text-brand-orange font-medium">
                  {formatCosmetic(defaultVariant.cosmeticCondition)}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-neutral-100 flex items-end justify-between gap-2">
          <div>
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold text-brand-black tabular-nums">
                {formatInr(product.minEffectivePriceInr)}
              </span>
              {hasDiscount && (
                <span className="text-xs text-neutral-400 line-through tabular-nums">
                  {formatInr(product.minOriginalPriceInr)}
                </span>
              )}
            </div>
            {product.variants.length > 1 && (
              <p className="text-[11px] text-neutral-500">{product.variants.length} configurations</p>
            )}
          </div>

          {product.reviewCount > 0 && (
            <div className="inline-flex items-center gap-1 text-xs font-medium text-neutral-700">
              <Star className="w-3.5 h-3.5 fill-brand-orange text-brand-orange" />
              <span>{product.averageRating}</span>
              <span className="text-neutral-400">({product.reviewCount})</span>
            </div>
          )}
        </div>
      </div>
    </Link>
  );
}
