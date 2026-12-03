import { MessageCircle, ShieldCheck, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppLink } from '../lib/format';
import { RetroPodsLogo } from './RetroPodsLogo';

export function Footer() {
  const { config } = useStore();
  const waNum = config?.store.whatsappNumber || '919999999999';
  const waUrl = buildWhatsAppLink(
    waNum,
    'Hi RetroPods Support, I have a question regarding an Apple iPod listing.'
  );

  return (
    <footer className="bg-brand-charcoal text-neutral-300 border-t border-neutral-800 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-4">
            <RetroPodsLogo dark size="sm" />
            <p className="text-sm text-neutral-400 leading-relaxed">
              Curated brand-new and diagnostic-verified pre-owned Apple iPods. Dispatched with care
              from our Delhi workshop.
            </p>
            <div className="flex flex-wrap gap-2 pt-1 text-xs">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-neutral-200">
                <Truck className="w-3.5 h-3.5 text-brand-blue" /> Delhi Dispatch • ₹99
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-neutral-200">
                <ShieldCheck className="w-3.5 h-3.5 text-brand-orange" /> Verified QC
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              iPod Collections
            </h3>
            <ul className="space-y-2.5 text-sm">
              {(config?.categories || []).map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={`/shop?category=${encodeURIComponent(cat.slug)}`}
                    className="hover:text-white transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
              <li>
                <Link to="/shop?condition=PRE_OWNED" className="hover:text-white transition-colors">
                  Inspected Pre-Owned
                </Link>
              </li>
              <li>
                <Link to="/shop?condition=NEW" className="hover:text-white transition-colors">
                  Brand-New Sealed
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Customer Care &amp; Orders
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/track" className="hover:text-white transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/orders" className="hover:text-white transition-colors">
                  Order History
                </Link>
              </li>
              <li>
                <Link to="/account" className="hover:text-white transition-colors">
                  My Account
                </Link>
              </li>
              <li>
                <Link to="/about" className="hover:text-white transition-colors">
                  About RetroPods
                </Link>
              </li>
              <li>
                <Link to="/faq" className="hover:text-white transition-colors">
                  FAQ
                </Link>
              </li>
              <li>
                <Link to="/contact" className="hover:text-white transition-colors">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white mb-4">
              Policies &amp; WhatsApp Desk
            </h3>
            <ul className="space-y-2.5 text-sm mb-5">
              <li>
                <Link to="/shipping-policy" className="hover:text-white transition-colors">
                  Shipping Policy
                </Link>
              </li>
              <li>
                <Link to="/cancellation-policy" className="hover:text-white transition-colors">
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link to="/no-return-policy" className="hover:text-white transition-colors">
                  No-Return Policy
                </Link>
              </li>
              <li>
                <Link to="/privacy-policy" className="hover:text-white transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/terms" className="hover:text-white transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              WhatsApp Support Only
            </a>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-neutral-500">
          <p>
            © {new Date().getFullYear()} RetroPods India. Independent vintage &amp; new iPod specialist.
            Not affiliated with Apple Inc.
          </p>
          <div className="flex items-center gap-4">
            <span>Currency: INR (₹)</span>
            <Link to="/admin/login" className="hover:text-neutral-300 transition-colors">
              Admin Portal
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
