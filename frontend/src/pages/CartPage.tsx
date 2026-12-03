import { ArrowRight, ShoppingBag, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { IpodFallbackArtwork } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { formatCondition, formatInr } from '../lib/format';

export function CartPage() {
  const { config, cartItems, updateCartQuantity, removeFromCart } = useStore();
  const subtotal = cartItems.reduce((sum, i) => sum + i.unitPriceInr * i.quantity, 0);
  const shipping = config?.store.shippingFeeInr ?? 99;
  const fullDiscount = Math.min(config?.store.fullPaymentDiscountInr ?? 200, subtotal);
  const codAdvance = Math.min(config?.store.codAdvanceInr ?? 499, subtotal + shipping);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="border-b border-neutral-200 pb-6 mb-8">
        <h1 className="text-3xl font-bold text-brand-black">Shopping Cart</h1>
        <p className="mt-1 text-sm text-neutral-600">
          Multi-item checkout enabled • Delhi delivery ₹{shipping} flat.
        </p>
      </div>

      {cartItems.length === 0 ? (
        <div className="rounded-3xl metallic-surface p-12 text-center space-y-3">
          <ShoppingBag className="w-10 h-10 text-neutral-400 mx-auto" />
          <h2 className="text-xl font-semibold">Your cart is empty</h2>
          <p className="text-sm text-neutral-600">Add a classic, nano, shuffle, or touch iPod to continue.</p>
          <Link
            to="/shop"
            className="inline-block mt-2 px-6 py-3 rounded-full bg-brand-black text-white text-xs font-semibold"
          >
            Explore Storefront
          </Link>
        </div>
      ) : (
        <div className="grid lg:grid-cols-12 gap-8">
          <div className="lg:col-span-8 space-y-4">
            {cartItems.map((item) => (
              <div
                key={item.variantId}
                className="flex flex-col sm:flex-row gap-4 p-4 rounded-2xl border border-neutral-200 bg-white shadow-subtle"
              >
                <Link
                  to={`/product/${item.slug}`}
                  className="w-full sm:w-32 h-28 rounded-xl overflow-hidden bg-brand-metallic shrink-0"
                >
                  {item.imageUrl ? (
                    <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                  ) : (
                    <IpodFallbackArtwork name={item.productName} />
                  )}
                </Link>

                <div className="flex-1 flex flex-col justify-between gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <Link
                        to={`/product/${item.slug}`}
                        className="font-semibold text-base text-brand-black hover:text-brand-blue"
                      >
                        {item.productName}
                      </Link>
                      <p className="text-xs text-neutral-600 mt-0.5">
                        {item.storageCapacity} • {item.color} • {formatCondition(item.condition)}
                        {item.batteryHealthPct ? ` • ${item.batteryHealthPct}% Battery` : ''}
                      </p>
                    </div>
                    <span className="font-bold text-base tabular-nums">
                      {formatInr(item.unitPriceInr * item.quantity)}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div className="inline-flex items-center rounded-full border border-neutral-300">
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.variantId, item.quantity - 1)}
                        disabled={item.quantity <= 1}
                        className="px-3 py-1 text-sm font-semibold disabled:opacity-40"
                      >
                        −
                      </button>
                      <span className="px-3 text-xs font-semibold tabular-nums">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => updateCartQuantity(item.variantId, item.quantity + 1)}
                        disabled={item.quantity >= item.availableStock}
                        className="px-3 py-1 text-sm font-semibold disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => removeFromCart(item.variantId)}
                      className="inline-flex items-center gap-1 text-xs text-neutral-500 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <aside className="lg:col-span-4">
            <div className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-6 space-y-4 sticky top-24">
              <h2 className="text-lg font-bold text-brand-black">Payment Options Preview</h2>
              <div className="space-y-2 text-sm border-b border-neutral-200 pb-4">
                <div className="flex justify-between">
                  <span className="text-neutral-600">Product Subtotal</span>
                  <span className="font-semibold tabular-nums">{formatInr(subtotal)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-600">Delhi Flat Shipping</span>
                  <span className="font-semibold tabular-nums">{formatInr(shipping)}</span>
                </div>
              </div>

              <div className="space-y-2 text-xs">
                <div className="rounded-xl bg-blue-50/70 border border-blue-200 p-3">
                  <div className="flex justify-between font-bold text-brand-blue">
                    <span>Full Online Pay (−{formatInr(fullDiscount)} on product)</span>
                    <span className="tabular-nums">{formatInr(subtotal - fullDiscount + shipping)}</span>
                  </div>
                </div>
                <div className="rounded-xl bg-white border border-neutral-200 p-3">
                  <div className="flex justify-between font-semibold text-brand-black">
                    <span>Cash on Delivery ({formatInr(codAdvance)} Advance)</span>
                    <span className="tabular-nums">
                      {formatInr(codAdvance)} now + {formatInr(subtotal + shipping - codAdvance)} COD
                    </span>
                  </div>
                </div>
              </div>

              <Link
                to="/checkout"
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-brand-blue hover:bg-brand-blue-dark text-white text-sm font-semibold transition-colors"
              >
                Proceed to Checkout <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
