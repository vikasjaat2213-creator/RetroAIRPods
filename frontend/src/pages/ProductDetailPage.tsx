import {
  AlertTriangle,
  BatteryCharging,
  CheckCircle2,
  Heart,
  MessageCircle,
  ShieldCheck,
  ShoppingBag,
  Star,
  Zap,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IpodFallbackArtwork, ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import {
  buildWhatsAppLink,
  formatCondition,
  formatCosmetic,
  formatDate,
  formatInr,
} from '../lib/format';
import type { Product, ProductVariant, ReviewItem } from '../types/api';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  const {
    config,
    user,
    addToCart,
    toggleWishlist,
    isWishlisted,
    recordRecentlyViewed,
    recentlyViewedIds,
  } = useStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<Product[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState<Product[]>([]);
  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);

  const [reviewsData, setReviewsData] = useState<{
    averageRating: number;
    totalCount: number;
    reviews: ReviewItem[];
  }>({ averageRating: 0, totalCount: 0, reviews: [] });
  const [canReview, setCanReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewComment, setReviewComment] = useState('');
  const [reviewMsg, setReviewMsg] = useState('');

  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!slug) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiRequest<{ product: Product; relatedProducts: Product[] }>(
          `/products/${slug}`
        );
        if (!active) return;
        setProduct(res.product);
        setRelatedProducts(res.relatedProducts || []);
        const activeVars = res.product.variants.filter((v) => v.isActive);
        const firstInStock =
          activeVars.find((v) => v.isDefault && v.stock > 0) ??
          activeVars.find((v) => v.stock > 0) ??
          activeVars[0] ??
          res.product.variants[0];
        setSelectedVariant(firstInStock || null);
        setSelectedImgIdx(0);
        setQuantity(1);
        recordRecentlyViewed(res.product.id);

        const rev = await apiRequest<{
          averageRating: number;
          totalCount: number;
          reviews: ReviewItem[];
        }>(`/reviews/product/${res.product.id}`);
        if (active) setReviewsData(rev);
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Product unavailable.');
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [slug, recordRecentlyViewed]);

  useEffect(() => {
    if (!product || !user) {
      setCanReview(false);
      return;
    }
    apiRequest<{
      canReview: boolean;
      existingReview: ReviewItem | null;
    }>(`/reviews/eligibility/${product.id}`)
      .then((res) => {
        setCanReview(res.canReview);
        if (res.existingReview) {
          setRating(res.existingReview.rating);
          setReviewTitle(res.existingReview.title || '');
          setReviewComment(res.existingReview.comment);
        }
      })
      .catch(() => setCanReview(false));
  }, [product, user]);

  useEffect(() => {
    if (!product) return;
    const otherIds = recentlyViewedIds.filter((id) => id !== product.id).slice(0, 4);
    if (otherIds.length === 0) {
      setRecentlyViewed([]);
      return;
    }
    apiRequest<Product[]>(`/products/batch?ids=${encodeURIComponent(otherIds.join(','))}`)
      .then((list) => setRecentlyViewed(list || []))
      .catch(() => {});
  }, [product, recentlyViewedIds]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-16">
        <div className="h-96 rounded-3xl bg-neutral-100 animate-pulse" />
      </div>
    );
  }

  if (!product || !selectedVariant) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold">Product Not Found</h1>
        <p className="text-sm text-neutral-600">{errorMsg || 'This iPod listing is unavailable.'}</p>
        <Link to="/shop" className="inline-block px-6 py-2.5 rounded-full bg-brand-black text-white text-sm font-semibold">
          Back to Shop
        </Link>
      </div>
    );
  }

  const outOfStock = !selectedVariant.isActive || selectedVariant.stock <= 0;
  const activeVariants = product.variants.filter((v) => v.isActive);
  const currentImg = product.images[selectedImgIdx] || product.primaryImage;
  const wishlisted = isWishlisted(product.id);
  const waHref = buildWhatsAppLink(
    config?.store.whatsappNumber || '919999999999',
    `Hi RetroPods, I have a question about ${product.name} (${selectedVariant.storageCapacity} / ${selectedVariant.color} / SKU: ${selectedVariant.sku}).`
  );

  const handleAddToCart = async () => {
    setFeedback(null);
    setErrorMsg(null);
    try {
      await addToCart(product, selectedVariant, quantity);
      setFeedback('Added to your shopping cart.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to add to cart.');
    }
  };

  const handleBuyNow = () => {
    if (outOfStock) return;
    navigate(`/checkout?mode=buy-now&variantId=${encodeURIComponent(selectedVariant.id)}&qty=${quantity}`);
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewMsg('');
    try {
      await apiRequest('/reviews', {
        method: 'POST',
        body: JSON.stringify({
          productId: product.id,
          rating,
          title: reviewTitle,
          comment: reviewComment,
        }),
      });
      const updated = await apiRequest<{
        averageRating: number;
        totalCount: number;
        reviews: ReviewItem[];
      }>(`/reviews/product/${product.id}`);
      setReviewsData(updated);
      setReviewMsg('Thank you! Your verified buyer review has been published.');
    } catch (err) {
      setReviewMsg(err instanceof Error ? err.message : 'Failed to submit review.');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-16">
      {/* Main Product Grid */}
      <div className="grid lg:grid-cols-12 gap-10">
        {/* Gallery */}
        <div className="lg:col-span-6 space-y-4">
          <div className="aspect-[4/3] rounded-3xl overflow-hidden bg-brand-metallic border border-neutral-200 relative">
            {currentImg ? (
              <img
                src={currentImg.url}
                alt={currentImg.altText || product.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <IpodFallbackArtwork name={product.name} />
            )}

            {outOfStock && (
              <span className="absolute top-4 left-4 px-3.5 py-1.5 rounded-full bg-red-600 text-white text-xs font-bold tracking-wider uppercase shadow">
                OUT OF STOCK
              </span>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {product.images.map((img, idx) => (
                <button
                  key={img.id}
                  type="button"
                  onClick={() => setSelectedImgIdx(idx)}
                  className={`w-20 h-16 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    idx === selectedImgIdx ? 'border-brand-blue' : 'border-neutral-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={img.url} alt={img.altText || ''} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Purchase Info & Variant Selector */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-full bg-brand-metallic font-semibold text-neutral-800">
                {product.category.name}
              </span>
              <span className="px-2.5 py-1 rounded-full bg-neutral-100 text-neutral-700 font-medium">
                {product.generation}
              </span>
              <span
                className={`px-2.5 py-1 rounded-full font-semibold ${
                  selectedVariant.condition === 'NEW'
                    ? 'bg-brand-blue/10 text-brand-blue'
                    : 'bg-brand-orange-soft text-brand-orange'
                }`}
              >
                {formatCondition(selectedVariant.condition)}
              </span>
            </div>

            <h1 className="mt-3 text-3xl sm:text-4xl font-bold tracking-tight text-brand-black">
              {product.name}
            </h1>

            <div className="mt-2 flex items-center gap-4 text-sm">
              <div className="inline-flex items-center gap-1.5 text-neutral-700">
                <Star className="w-4 h-4 fill-brand-orange text-brand-orange" />
                <span className="font-semibold">{reviewsData.averageRating || 'No ratings'}</span>
                <span className="text-neutral-400">({reviewsData.totalCount} reviews)</span>
              </div>
              <span className="text-xs font-mono text-neutral-500">SKU: {selectedVariant.sku}</span>
            </div>
          </div>

          <div className="flex items-baseline gap-3">
            <span className="text-3xl font-extrabold text-brand-black tabular-nums">
              {formatInr(selectedVariant.effectivePriceInr)}
            </span>
            {selectedVariant.discountedPriceInr &&
              selectedVariant.discountedPriceInr < selectedVariant.priceInr && (
                <span className="text-lg text-neutral-400 line-through tabular-nums">
                  {formatInr(selectedVariant.priceInr)}
                </span>
              )}
            <span className="text-xs font-medium text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full">
              Save ₹{config?.store.fullPaymentDiscountInr ?? 200} extra on Full Online Pay
            </span>
          </div>

          {/* Variants Selector */}
          {activeVariants.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                Select Configuration
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {activeVariants.map((v) => {
                  const active = v.id === selectedVariant.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setSelectedVariant(v);
                        setQuantity(1);
                      }}
                      className={`text-left p-3 rounded-xl border transition-all ${
                        active
                          ? 'border-brand-blue bg-brand-blue/5 ring-1 ring-brand-blue'
                          : 'border-neutral-200 hover:border-neutral-300 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-brand-black">
                          {v.storageCapacity} • {v.color}
                        </span>
                        <span className="text-xs font-bold tabular-nums">
                          {formatInr(v.effectivePriceInr)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-neutral-600">
                        <span>
                          {formatCondition(v.condition)}
                          {v.condition === 'PRE_OWNED' && v.cosmeticCondition
                            ? ` • ${formatCosmetic(v.cosmeticCondition)}`
                            : ''}
                        </span>
                        <span className={v.stock > 0 ? 'text-emerald-700 font-medium' : 'text-red-600 font-semibold'}>
                          {v.stock > 0 ? `${v.stock} in stock` : 'Out of stock'}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mandatory Pre-Owned Condition Dossier */}
          {selectedVariant.condition === 'PRE_OWNED' && (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand-orange">
                <BatteryCharging className="w-4 h-4" />
                Pre-Owned Condition &amp; Inspection Report
              </div>
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-neutral-500 block">Battery Health</span>
                  <span className="font-semibold text-brand-black">
                    {selectedVariant.batteryHealthPct ?? 'Tested'}%
                  </span>
                </div>
                <div>
                  <span className="text-neutral-500 block">Cosmetic Grade</span>
                  <span className="font-semibold text-brand-black">
                    {formatCosmetic(selectedVariant.cosmeticCondition)}
                  </span>
                </div>
              </div>
              <div className="text-xs space-y-1 pt-1 border-t border-amber-200/70">
                <p>
                  <strong className="text-neutral-800">Disclosed Defects / Wear: </strong>
                  <span className="text-neutral-700">{selectedVariant.defectsOrIssues}</span>
                </p>
                <p>
                  <strong className="text-neutral-800">Functional Verification: </strong>
                  <span className="text-neutral-700">{selectedVariant.functionalCondition}</span>
                </p>
              </div>
            </div>
          )}

          <p className="text-sm text-neutral-700 leading-relaxed">{product.description}</p>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            {!outOfStock && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  Quantity
                </span>
                <div className="inline-flex items-center rounded-full border border-neutral-300 bg-white">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="px-3.5 py-1.5 text-sm font-semibold hover:bg-neutral-100 rounded-l-full"
                  >
                    −
                  </button>
                  <span className="px-3 text-sm font-semibold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(selectedVariant.stock, q + 1))}
                    className="px-3.5 py-1.5 text-sm font-semibold hover:bg-neutral-100 rounded-r-full"
                  >
                    +
                  </button>
                </div>
                <span className="text-xs text-neutral-500">
                  {selectedVariant.stock} unit(s) available
                </span>
              </div>
            )}

            {feedback && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center justify-between">
                <span>{feedback}</span>
                <Link to="/cart" className="underline font-semibold">
                  View Cart →
                </Link>
              </div>
            )}

            {errorMsg && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={outOfStock}
                onClick={handleAddToCart}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-brand-black hover:bg-neutral-800 disabled:bg-neutral-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
              >
                <ShoppingBag className="w-4 h-4" />
                {outOfStock ? 'Out of Stock' : 'Add to Cart'}
              </button>

              <button
                type="button"
                disabled={outOfStock}
                onClick={handleBuyNow}
                className="flex-1 min-w-[160px] inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-brand-blue hover:bg-brand-blue-dark disabled:bg-neutral-300 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
              >
                <Zap className="w-4 h-4" />
                {outOfStock ? 'Unavailable' : 'Buy Now'}
              </button>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id, selectedVariant.id)}
                aria-label="Toggle wishlist"
                className="p-3.5 rounded-full border border-neutral-300 hover:bg-neutral-50 transition-colors"
              >
                <Heart
                  className={`w-5 h-5 ${
                    wishlisted ? 'fill-brand-orange text-brand-orange' : 'text-neutral-700'
                  }`}
                />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-xs text-neutral-600">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-brand-blue" />
                Warranty: <strong className="text-brand-black">{product.warrantyDuration}</strong>
              </span>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold hover:underline"
              >
                <MessageCircle className="w-4 h-4" /> Ask on WhatsApp
              </a>
            </div>
          </div>

          <div className="rounded-xl bg-[#FBFBFD] border border-neutral-200 p-3.5 text-xs text-neutral-600 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-brand-orange shrink-0 mt-0.5" />
            <div>
              <strong>Policy Notice:</strong> RetroPods operates a{' '}
              <Link to="/no-return-policy" className="text-brand-blue underline">
                No-Return Policy
              </Link>{' '}
              (statutory protection applies for defective, damaged, or misrepresented units).
              Currently delivering in <strong>Delhi</strong> (₹{config?.store.shippingFeeInr ?? 99}{' '}
              flat shipping).
            </div>
          </div>
        </div>
      </div>

      {/* Technical Specifications */}
      {Object.keys(product.specs || {}).length > 0 && (
        <section className="rounded-3xl border border-neutral-200 p-6 sm:p-8 bg-[#FBFBFD]">
          <h2 className="text-xl font-bold text-brand-black mb-4">Technical Specifications</h2>
          <dl className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {Object.entries(product.specs).map(([k, v]) => (
              <div key={k} className="bg-white rounded-xl p-4 border border-neutral-200/80">
                <dt className="text-xs font-semibold uppercase tracking-wider text-neutral-500">
                  {k}
                </dt>
                <dd className="mt-1 text-sm font-medium text-brand-black">{v}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {/* Verified Purchase Reviews */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-200 pb-4">
          <div>
            <h2 className="text-2xl font-bold text-brand-black">Verified Buyer Reviews</h2>
            <p className="text-sm text-neutral-600">
              All reviews are readable publicly. Only customers with a verified purchase of this
              item can write or update a review.
            </p>
          </div>
          <div className="flex items-center gap-2 bg-brand-metallic px-4 py-2 rounded-full">
            <Star className="w-5 h-5 fill-brand-orange text-brand-orange" />
            <span className="font-bold text-lg">{reviewsData.averageRating || '—'}</span>
            <span className="text-xs text-neutral-500">({reviewsData.totalCount} total)</span>
          </div>
        </div>

        {canReview ? (
          <form
            onSubmit={handleSubmitReview}
            className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-5 space-y-4"
          >
            <h3 className="text-sm font-bold text-brand-black">
              Write Your Verified Purchase Review
            </h3>
            <div className="flex items-center gap-2">
              <span className="text-xs font-medium text-neutral-600">Rating:</span>
              {[1, 2, 3, 4, 5].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setRating(n)}
                  className="p-1"
                  aria-label={`${n} stars`}
                >
                  <Star
                    className={`w-5 h-5 ${
                      n <= rating ? 'fill-brand-orange text-brand-orange' : 'text-neutral-300'
                    }`}
                  />
                </button>
              ))}
            </div>
            <input
              type="text"
              value={reviewTitle}
              onChange={(e) => setReviewTitle(e.target.value)}
              placeholder="Headline (optional)"
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            <textarea
              required
              minLength={5}
              rows={3}
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder="Share your experience with condition, battery life, and sound..."
              className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300 bg-white"
            />
            {reviewMsg && <p className="text-xs font-medium text-brand-blue">{reviewMsg}</p>}
            <button
              type="submit"
              className="px-5 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold hover:bg-brand-blue-dark"
            >
              Submit Verified Review
            </button>
          </form>
        ) : (
          <div className="rounded-xl bg-neutral-50 border border-neutral-200 px-4 py-3 text-xs text-neutral-600">
            {user
              ? 'Verified review submission unlocks automatically once you have a confirmed purchase of this iPod in your account.'
              : 'Sign in with the customer account used to purchase this iPod to submit a verified review.'}
          </div>
        )}

        {reviewsData.reviews.length === 0 ? (
          <p className="text-sm text-neutral-500">No verified customer reviews yet.</p>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {reviewsData.reviews.map((rev) => (
              <div key={rev.id} className="rounded-2xl border border-neutral-200 p-5 bg-white space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: rev.rating }).map((_, idx) => (
                      <Star key={idx} className="w-4 h-4 fill-brand-orange text-brand-orange" />
                    ))}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" /> Verified Purchase
                  </span>
                </div>
                {rev.title && <h4 className="font-semibold text-sm text-brand-black">{rev.title}</h4>}
                <p className="text-sm text-neutral-700 leading-relaxed">{rev.comment}</p>
                <div className="text-xs text-neutral-500 pt-1">
                  {rev.reviewerName} • {formatDate(rev.createdAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-brand-black">Related iPods</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Viewed */}
      {recentlyViewed.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-brand-black">Recently Viewed</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {recentlyViewed.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
