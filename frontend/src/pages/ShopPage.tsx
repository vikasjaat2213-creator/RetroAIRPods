import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ProductCard } from '../components/ProductCard';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import type { Product } from '../types/api';

export function ShopPage() {
  const { config } = useStore();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [category, setCategory] = useState(searchParams.get('category') || 'all');
  const [condition, setCondition] = useState(searchParams.get('condition') || 'ALL');
  const [minPrice, setMinPrice] = useState(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState(searchParams.get('maxPrice') || '');
  const [inStockOnly, setInStockOnly] = useState(searchParams.get('inStockOnly') === 'true');
  const [sort, setSort] = useState(searchParams.get('sort') || 'newest');

  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Sync URL query params if clicked from Navbar links
  useEffect(() => {
    setSearch(searchParams.get('search') || '');
    setCategory(searchParams.get('category') || 'all');
    setCondition(searchParams.get('condition') || 'ALL');
    setSort(searchParams.get('sort') || 'newest');
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    async function fetchCatalog() {
      setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (search.trim()) qs.set('search', search.trim());
        if (category && category !== 'all') qs.set('category', category);
        if (condition !== 'ALL') qs.set('condition', condition);
        if (minPrice) qs.set('minPrice', minPrice);
        if (maxPrice) qs.set('maxPrice', maxPrice);
        if (inStockOnly) qs.set('inStockOnly', 'true');
        qs.set('sort', sort);

        const res = await apiRequest<{
          items: Product[];
          pagination: { total: number };
        }>(`/products?${qs.toString()}`);

        if (!active) return;
        setProducts(res.items || []);
        setTotal(res.pagination?.total ?? 0);
      } finally {
        if (active) setLoading(false);
      }
    }
    fetchCatalog();
    return () => {
      active = false;
    };
  }, [search, category, condition, minPrice, maxPrice, inStockOnly, sort]);

  const resetFilters = () => {
    setSearch('');
    setCategory('all');
    setCondition('ALL');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setSort('newest');
    setSearchParams({});
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-8 border-b border-neutral-200">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
            Storefront
          </p>
          <h1 className="mt-1 text-3xl sm:text-4xl font-bold tracking-tight text-brand-black">
            Curated Apple iPods
          </h1>
          <p className="mt-1 text-sm text-neutral-600">
            {total} {total === 1 ? 'listing' : 'listings'} available from verified database stock.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative w-full sm:w-64">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search model, storage, SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm rounded-full bg-brand-metallic border border-neutral-200 focus:bg-white focus:border-brand-blue focus:outline-none"
            />
          </div>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            aria-label="Sort products"
            className="px-4 py-2 text-sm rounded-full bg-white border border-neutral-300 font-medium text-neutral-800 focus:outline-none focus:border-brand-blue"
          >
            <option value="newest">Sort: Newest</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="popularity">Popularity</option>
          </select>
        </div>
      </div>

      <div className="mt-8 grid lg:grid-cols-12 gap-8">
        {/* Sidebar Filters */}
        <aside className="lg:col-span-3 space-y-6">
          <div className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-5 space-y-5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-2 text-sm font-semibold text-brand-black">
                <SlidersHorizontal className="w-4 h-4 text-brand-blue" /> Filters
              </span>
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs text-brand-blue hover:underline inline-flex items-center gap-1"
              >
                <X className="w-3 h-3" /> Reset
              </button>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-500 block mb-2">
                Category
              </label>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  className={`w-full text-left px-3 py-1.5 rounded-lg text-sm transition-colors ${
                    category === 'all'
                      ? 'bg-brand-black text-white font-medium'
                      : 'text-neutral-700 hover:bg-neutral-200/60'
                  }`}
                >
                  All iPod Lines
                </button>
                {(config?.categories || []).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.slug)}
                    className={`w-full text-left px-3 py-1.5 rounded-lg text-sm transition-colors ${
                      category === c.slug
                        ? 'bg-brand-black text-white font-medium'
                        : 'text-neutral-700 hover:bg-neutral-200/60'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-500 block mb-2">
                Condition
              </label>
              <div className="grid grid-cols-3 gap-1.5 text-xs">
                {[
                  { val: 'ALL', label: 'All' },
                  { val: 'NEW', label: 'New' },
                  { val: 'PRE_OWNED', label: 'Pre-Owned' },
                ].map((opt) => (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setCondition(opt.val)}
                    className={`py-2 px-2 rounded-lg font-medium border transition-colors ${
                      condition === opt.val
                        ? 'bg-brand-blue text-white border-brand-blue'
                        : 'bg-white text-neutral-700 border-neutral-200 hover:border-neutral-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold uppercase tracking-wider text-neutral-500 block mb-2">
                Price Range (INR)
              </label>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  min={0}
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  placeholder="Min ₹"
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-neutral-200 bg-white"
                />
                <input
                  type="number"
                  min={0}
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  placeholder="Max ₹"
                  className="w-full px-3 py-1.5 text-sm rounded-lg border border-neutral-200 bg-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-sm text-neutral-800 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => setInStockOnly(e.target.checked)}
                className="rounded border-neutral-300 text-brand-blue focus:ring-brand-blue"
              />
              In stock only
            </label>
          </div>
        </aside>

        {/* Product Grid */}
        <div className="lg:col-span-9">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <div key={n} className="h-80 rounded-2xl bg-neutral-100 animate-pulse" />
              ))}
            </div>
          ) : products.length === 0 ? (
            <div className="rounded-3xl metallic-surface p-12 text-center">
              <Filter className="w-10 h-10 text-neutral-400 mx-auto mb-3" />
              <h2 className="text-xl font-semibold text-brand-black">No iPods Match Yet</h2>
              <p className="mt-2 text-sm text-neutral-600 max-w-md mx-auto">
                There are currently no published listings matching these criteria in the database.
                Try clearing filters or check back once the admin publishes new inventory.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-5 px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold hover:bg-neutral-800"
              >
                Clear All Filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
              {products.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
