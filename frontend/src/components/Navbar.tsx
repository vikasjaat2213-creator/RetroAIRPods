import { Heart, Menu, Package, Search, ShoppingBag, User, X } from 'lucide-react';
import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { RetroPodsLogo } from './RetroPodsLogo';

export function Navbar() {
  const { config, user, cartCount, wishlistProductIds, logoutCustomer } = useStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
    setMobileOpen(false);
  };

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-brand-blue' : 'text-neutral-700 hover:text-brand-black'
    }`;

  return (
    <header className="sticky top-0 z-40 no-print">
      {config?.store.announcementActive && config.store.announcementBanner && (
        <div className="bg-brand-black text-white text-xs py-2 px-4 text-center tracking-wide">
          <span className="inline-flex items-center gap-2">
            <span className="h-1.5 w-1.5 rounded-full bg-brand-orange inline-block" />
            {config.store.announcementBanner}
          </span>
        </div>
      )}

      <nav className="bg-white/90 backdrop-blur-md border-b border-neutral-200/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="shrink-0" aria-label="RetroPods Home">
            <RetroPodsLogo size="sm" />
          </Link>

          <div className="hidden lg:flex items-center gap-7">
            <NavLink to="/shop" className={navClass}>
              Shop All
            </NavLink>
            <NavLink to="/shop?category=ipod-classic" className="text-sm font-medium text-neutral-700 hover:text-brand-black">
              Classic
            </NavLink>
            <NavLink to="/shop?category=ipod-nano" className="text-sm font-medium text-neutral-700 hover:text-brand-black">
              Nano
            </NavLink>
            <NavLink to="/track" className={navClass}>
              Track Order
            </NavLink>
            <NavLink to="/about" className={navClass}>
              About
            </NavLink>
            <NavLink to="/contact" className={navClass}>
              Support
            </NavLink>
          </div>

          <form onSubmit={handleSearch} className="hidden md:flex items-center relative w-56 lg:w-64">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 pointer-events-none" />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search iPods..."
              aria-label="Search iPods"
              className="w-full pl-9 pr-3 py-1.5 text-sm rounded-full bg-brand-metallic border border-neutral-200 focus:outline-none focus:border-brand-blue focus:bg-white transition-all"
            />
          </form>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/wishlist"
              aria-label="Wishlist"
              className="relative p-2 rounded-full hover:bg-neutral-100 transition-colors"
            >
              <Heart className="w-5 h-5 text-neutral-800" />
              {wishlistProductIds.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-orange text-white text-[11px] font-semibold flex items-center justify-center">
                  {wishlistProductIds.length}
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              aria-label="Shopping Cart"
              className="relative p-2 rounded-full hover:bg-neutral-100 transition-colors"
            >
              <ShoppingBag className="w-5 h-5 text-neutral-800" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-brand-blue text-white text-[11px] font-semibold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            {user ? (
              <div className="hidden sm:flex items-center gap-2 pl-2 border-l border-neutral-200">
                <Link
                  to="/orders"
                  className="p-2 rounded-full hover:bg-neutral-100 text-neutral-700"
                  title="Order History"
                >
                  <Package className="w-4 h-4" />
                </Link>
                <Link
                  to="/account"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-brand-metallic hover:bg-neutral-200 text-xs font-semibold text-brand-black transition-colors"
                >
                  <User className="w-3.5 h-3.5 text-brand-blue" />
                  <span className="max-w-[90px] truncate">{user.name.split(' ')[0]}</span>
                </Link>
                <button
                  type="button"
                  onClick={logoutCustomer}
                  className="text-xs text-neutral-500 hover:text-brand-black px-1.5"
                >
                  Sign out
                </button>
              </div>
            ) : (
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-brand-black hover:bg-neutral-800 text-white text-xs font-semibold transition-colors"
              >
                <User className="w-3.5 h-3.5" />
                Sign In
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileOpen((v) => !v)}
              aria-label="Toggle menu"
              className="lg:hidden p-2 rounded-full hover:bg-neutral-100"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileOpen && (
          <div className="lg:hidden border-t border-neutral-200 bg-white px-4 py-4 space-y-4">
            <form onSubmit={handleSearch} className="relative">
              <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-2.5" />
              <input
                type="search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search Classic, Nano, Shuffle, Touch..."
                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl bg-brand-metallic border border-neutral-200"
              />
            </form>
            <div className="grid grid-cols-2 gap-2 text-sm font-medium">
              <Link to="/shop" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                Shop All
              </Link>
              <Link to="/track" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                Track Order
              </Link>
              <Link to="/orders" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                Order History
              </Link>
              <Link to="/about" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                About Us
              </Link>
              <Link to="/contact" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                WhatsApp Support
              </Link>
              <Link to="/faq" onClick={() => setMobileOpen(false)} className="py-2 px-3 rounded-lg hover:bg-neutral-100">
                FAQ
              </Link>
            </div>
            <div className="pt-2 border-t border-neutral-200 flex items-center justify-between">
              {user ? (
                <>
                  <Link
                    to="/account"
                    onClick={() => setMobileOpen(false)}
                    className="text-sm font-semibold text-brand-blue"
                  >
                    My Account ({user.name})
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      logoutCustomer();
                      setMobileOpen(false);
                    }}
                    className="text-xs text-neutral-500"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <Link
                  to="/login"
                  onClick={() => setMobileOpen(false)}
                  className="w-full text-center py-2.5 rounded-full bg-brand-black text-white text-sm font-semibold"
                >
                  Customer Sign In / Register
                </Link>
              )}
            </div>
          </div>
        )}
      </nav>
    </header>
  );
}
