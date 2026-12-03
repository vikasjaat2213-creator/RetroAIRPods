import { Award, BatteryCharging, Cpu, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';

export function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-12">
      <div className="space-y-4 border-b border-neutral-200 pb-8">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
          Our Story &amp; Standards
        </p>
        <h1 className="text-4xl font-extrabold tracking-tight text-brand-black">
          Preserving Pure Portable Audio.
        </h1>
        <p className="text-base text-neutral-600 leading-relaxed max-w-3xl">
          RetroPods was founded in Delhi for collectors, audiophiles, and listeners seeking
          distraction-free dedicated music players. We source both factory-sealed classics and
          diagnostically verified pre-owned Apple iPods across Classic, Nano, Shuffle, and Touch
          generations.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-neutral-200 p-6 space-y-2 bg-[#FBFBFD]">
          <BatteryCharging className="w-6 h-6 text-emerald-600" />
          <h2 className="font-bold text-lg">Honest Battery &amp; Health Reporting</h2>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Every pre-owned listing mandates verified battery health percentage, cosmetic grade
            (Like New, Excellent, Good, Fair), explicit defect notes, and functional test coverage.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 p-6 space-y-2 bg-[#FBFBFD]">
          <Cpu className="w-6 h-6 text-brand-blue" />
          <h2 className="font-bold text-lg">Click-Wheel &amp; DAC Verification</h2>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Every unit undergoes tactile wheel sensitivity checks, hold-switch verification,
            30-pin/Lightning sync validation, storage health screening, and stereo jack testing.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 p-6 space-y-2 bg-[#FBFBFD]">
          <Award className="w-6 h-6 text-brand-orange" />
          <h2 className="font-bold text-lg">Zero Fake Catalog</h2>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Every SKU visible on RetroPods corresponds to live inventory managed by our Delhi
            workshop, backed by atomic stock protection during checkout.
          </p>
        </div>

        <div className="rounded-2xl border border-neutral-200 p-6 space-y-2 bg-[#FBFBFD]">
          <ShieldCheck className="w-6 h-6 text-brand-black" />
          <h2 className="font-bold text-lg">Delhi Workshop Dispatch</h2>
          <p className="text-sm text-neutral-600 leading-relaxed">
            Orders dispatch directly from New Delhi with transparent flat ₹99 shipping and manual
            courier tracking updates over Email and WhatsApp.
          </p>
        </div>
      </div>

      <div className="rounded-3xl metallic-surface p-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div>
          <h3 className="text-xl font-bold text-brand-black">Looking for a specific generation?</h3>
          <p className="text-sm text-neutral-600 mt-1">
            Browse live inventory or reach our sourcing team directly on WhatsApp.
          </p>
        </div>
        <div className="flex gap-3">
          <Link
            to="/shop"
            className="px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
          >
            Explore Shop
          </Link>
          <Link
            to="/contact"
            className="px-5 py-2.5 rounded-full bg-white border border-neutral-300 text-xs font-semibold"
          >
            WhatsApp Support
          </Link>
        </div>
      </div>
    </div>
  );
}
