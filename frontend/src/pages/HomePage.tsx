import {
  ArrowRight,
  Award,
  BatteryCharging,
  CheckCircle2,
  Disc3,
  ShieldCheck,
  Sparkles,
  Truck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { InteractiveClickWheelHero } from '../components/InteractiveClickWheelHero';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types/api';

function EmptyCatalogNotice({ title }: { title: string }) {
  return (
    <div className="rounded-3xl metallic-surface p-8 sm:p-10 text-center max-w-2xl mx-auto">
      <div className="w-12 h-12 rounded-2xl bg-white border border-neutral-200 shadow-subtle flex items-center justify-center mx-auto mb-4">
        <Disc3 className="w-6 h-6 text-brand-blue" />
      </div>
      <h3 className="text-lg font-semibold text-brand-black">{title}</h3>
      <p className="mt-2 text-sm text-neutral-600 leading-relaxed">
        RetroPods never displays placeholder or demo inventory. Products listed here come directly
        from verified workshop inventory added by the store administrator.
      </p>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
        <Link
          to="/contact"
          className="px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold hover:bg-neutral-800 transition-colors"
        >
          Request Sourcing on WhatsApp
        </Link>
        <Link
          to="/shop"
          className="px-5 py-2.5 rounded-full bg-white border border-neutral-300 text-brand-black text-xs font-semibold hover:bg-neutral-50 transition-colors"
        >
          Open Storefront Filter
        </Link>
      </div>
    </div>
  );
}

export function HomePage() {
  const { config } = useStore();
  const [featured, setFeatured] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadHomeProducts() {
      try {
        const [featRes, newRes, bestRes] = await Promise.all([
          apiRequest<{ items: Product[] }>('/products?featured=true&limit=4'),
          apiRequest<{ items: Product[] }>('/products?sort=newest&limit=4'),
          apiRequest<{ items: Product[] }>('/products?sort=popularity&limit=4'),
        ]);
        if (!active) return;
        setFeatured(featRes.items || []);
        setNewArrivals(newRes.items || []);
        setBestSellers(bestRes.items || []);
      } catch {
        // Leave empty gracefully
      } finally {
        if (active) setLoading(false);
      }
    }
    loadHomeProducts();
    return () => {
      active = false;
    };
  }, []);

  const hasAnyProducts =
    featured.length > 0 || newArrivals.length > 0 || bestSellers.length > 0;

  return (
    <div className="bg-white">
      {/* Cinematic Hero */}
      <section className="relative overflow-hidden border-b border-neutral-200/80 bg-gradient-to-b from-white via-[#FBFBFD] to-[#F2F3F7]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-neutral-200 shadow-subtle text-xs font-semibold text-neutral-800">
              <span className="w-2 h-2 rounded-full bg-brand-orange" />
              Curated in Delhi • Pure Lossless Nostalgia
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-brand-black leading-[1.06]">
              Iconic Sound.{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand-black via-brand-blue to-brand-orange">
                Tactile Soul.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-neutral-600 max-w-xl leading-relaxed">
              Discover brand-new sealed collector finds and rigorously inspected pre-owned Apple
              iPods—complete with verified battery health, cosmetic grading, and transparent Delhi
              dispatch.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Link
                to="/shop"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-brand-blue hover:bg-brand-blue-dark text-white text-sm font-semibold shadow-sm transition-all"
              >
                Explore Storefront
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/shop?condition=PRE_OWNED"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white hover:bg-neutral-50 border border-neutral-300 text-brand-black text-sm font-semibold transition-all"
              >
                Inspected Pre-Owned
              </Link>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 text-xs text-neutral-700">
              <div className="flex items-center gap-2 bg-white/80 rounded-xl px-3.5 py-2.5 border border-neutral-200">
                <Sparkles className="w-4 h-4 text-brand-blue shrink-0" />
                <span>
                  Flat <strong>₹{config?.store.fullPaymentDiscountInr ?? 200} OFF</strong> Full
                  Online Payment
                </span>
              </div>
              <div className="flex items-center gap-2 bg-white/80 rounded-xl px-3.5 py-2.5 border border-neutral-200">
                <CheckCircle2 className="w-4 h-4 text-brand-orange shrink-0" />
                <span>
                  COD with <strong>₹{config?.store.codAdvanceInr ?? 499}</strong> Advance
                </span>
              </div>
              <div className="flex items-center gap-2 bg-white/80 rounded-xl px-3.5 py-2.5 border border-neutral-200">
                <Truck className="w-4 h-4 text-neutral-800 shrink-0" />
                <span>
                  Delhi Dispatch • Flat <strong>₹{config?.store.shippingFeeInr ?? 99}</strong>
                </span>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <InteractiveClickWheelHero />
          </div>
        </div>
      </section>

      {/* Category Navigation */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
        <div className="flex items-end justify-between mb-8 gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
              Collections
            </p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-bold tracking-tight text-brand-black">
              Shop by iPod Generation
            </h2>
          </div>
          <Link to="/shop" className="text-sm font-semibold text-brand-blue hover:underline">
            View all →
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {(config?.categories || []).map((cat, idx) => (
            <Link
              key={cat.id}
              to={`/shop?category=${encodeURIComponent(cat.slug)}`}
              className="group rounded-2xl p-6 metallic-surface hover:bg-white hover:shadow-elevated transition-all duration-300 flex flex-col justify-between min-h-[170px]"
            >
              <div>
                <span className="text-[11px] font-mono font-semibold text-neutral-500">
                  0{idx + 1}
                </span>
                <h3 className="mt-2 text-xl font-bold text-brand-black group-hover:text-brand-blue transition-colors">
                  {cat.name}
                </h3>
                <p className="mt-2 text-xs text-neutral-600 leading-relaxed line-clamp-3">
                  {cat.description}
                </p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-black group-hover:text-brand-blue">
                Browse {cat.name}
                <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Live Database Featured / New Arrivals / Best Sellers */}
      {loading ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-72 rounded-2xl bg-neutral-100 animate-pulse" />
            ))}
          </div>
        </section>
      ) : !hasAnyProducts ? (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <EmptyCatalogNotice title="Curated iPod Drops Launching Soon" />
        </section>
      ) : (
        <>
          {featured.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
              <div className="flex items-end justify-between mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">
                    Spotlight
                  </p>
                  <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-brand-black">
                    Featured Collections
                  </h2>
                </div>
                <Link to="/shop" className="text-sm font-semibold text-brand-blue hover:underline">
                  Shop all →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {featured.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {newArrivals.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
              <div className="flex items-end justify-between mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
                    Freshly Listed
                  </p>
                  <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-brand-black">
                    New Arrivals
                  </h2>
                </div>
                <Link
                  to="/shop?sort=newest"
                  className="text-sm font-semibold text-brand-blue hover:underline"
                >
                  See latest →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {newArrivals.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}

          {bestSellers.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
              <div className="flex items-end justify-between mb-6">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-widest text-brand-orange">
                    Most Popular
                  </p>
                  <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-brand-black">
                    Best Sellers
                  </h2>
                </div>
                <Link
                  to="/shop?sort=popularity"
                  className="text-sm font-semibold text-brand-blue hover:underline"
                >
                  Top rated →
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {bestSellers.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Brand Introduction */}
      <section className="mt-12 bg-[#FBFBFD] border-y border-neutral-200/80 py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid lg:grid-cols-2 gap-12 items-center">
          <div className="space-y-4">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
              The RetroPods Standard
            </p>
            <h2 className="text-3xl font-bold tracking-tight text-brand-black">
              Every Pre-Owned iPod Comes With Full Diagnostic Transparency.
            </h2>
            <p className="text-neutral-600 leading-relaxed text-sm sm:text-base">
              Buying vintage or pre-owned personal audio shouldn&apos;t feel like guesswork. Before
              any pre-owned unit is published from our Delhi workshop, we document its exact battery
              health percentage, cosmetic grade, click-wheel and 3.5mm audio check, and honest
              blemish disclosure—before you ever hit checkout.
            </p>
            <div className="pt-2">
              <Link
                to="/about"
                className="inline-flex items-center gap-2 text-sm font-semibold text-brand-blue hover:underline"
              >
                Read our restoration &amp; testing standards <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="rounded-2xl bg-white p-5 border border-neutral-200 shadow-subtle">
              <BatteryCharging className="w-6 h-6 text-emerald-600 mb-3" />
              <h3 className="font-semibold text-brand-black text-sm">Verified Battery Health</h3>
              <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                Mandatory battery percentage disclosure on every pre-owned variant listing.
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-neutral-200 shadow-subtle">
              <Award className="w-6 h-6 text-brand-orange mb-3" />
              <h3 className="font-semibold text-brand-black text-sm">Honest Cosmetic Grading</h3>
              <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                Like New, Excellent, Good, or Fair—paired with explicit scratch/defect notes.
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-neutral-200 shadow-subtle">
              <ShieldCheck className="w-6 h-6 text-brand-blue mb-3" />
              <h3 className="font-semibold text-brand-black text-sm">Verified Buyer Reviews</h3>
              <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                Only customers who purchased an iPod from RetroPods can publish a review.
              </p>
            </div>
            <div className="rounded-2xl bg-white p-5 border border-neutral-200 shadow-subtle">
              <Truck className="w-6 h-6 text-brand-black mb-3" />
              <h3 className="font-semibold text-brand-black text-sm">Delhi NCR Coverage</h3>
              <p className="mt-1 text-xs text-neutral-600 leading-relaxed">
                Active checkout across Delhi with manual tracking &amp; ₹99 flat shipping.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
