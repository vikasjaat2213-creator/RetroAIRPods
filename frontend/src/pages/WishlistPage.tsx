import { Heart, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types/api';

export function WishlistPage() {
  const { wishlistProductIds, toggleWishlist } = useStore();
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      if (wishlistProductIds.length === 0) {
        setProducts([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const res = await apiRequest<Product[]>(
          `/products/batch?ids=${encodeURIComponent(wishlistProductIds.join(','))}`
        );
        if (active) setProducts(res || []);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [wishlistProductIds]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-neutral-200 pb-6">
        <h1 className="text-3xl font-bold text-brand-black">Saved Wishlist</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Keep track of classic and new Apple iPods you plan to collect.
        </p>
      </div>

      {loading ? (
        <div className="h-60 rounded-2xl bg-neutral-100 animate-pulse" />
      ) : products.length === 0 ? (
        <div className="rounded-3xl metallic-surface p-12 text-center space-y-3">
          <Heart className="w-10 h-10 text-neutral-400 mx-auto" />
          <h2 className="text-xl font-semibold">Your wishlist is empty</h2>
          <p className="text-sm text-neutral-600">Tap the heart icon on any iPod listing to save it here.</p>
          <Link
            to="/shop"
            className="inline-block mt-2 px-6 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
          >
            Browse iPods
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {products.map((product) => (
            <div key={product.id} className="space-y-2">
              <ProductCard product={product} />
              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-medium text-neutral-600 hover:text-red-600"
              >
                <Trash2 className="w-3.5 h-3.5" /> Remove from Wishlist
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
