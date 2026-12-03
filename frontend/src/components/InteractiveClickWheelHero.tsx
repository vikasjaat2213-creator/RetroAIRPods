import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';

const SHOWCASE_SLIDES = [
  {
    era: 'IPOD CLASSIC LINE',
    title: 'Pure Click-Wheel Mastery',
    subtitle: 'Wolfson & Cirrus DAC clarity. Stainless steel craft.',
    badge: 'Lossless Heritage',
    categorySlug: 'ipod-classic',
    accent: 'text-brand-blue',
  },
  {
    era: 'IPOD NANO LINE',
    title: 'Anodized Minimalist Form',
    subtitle: 'Featherlight aluminum geometry built for daily focus.',
    badge: 'Ultra-Portable',
    categorySlug: 'ipod-nano',
    accent: 'text-brand-orange',
  },
  {
    era: 'IPOD SHUFFLE LINE',
    title: 'Zero Distraction Audio',
    subtitle: 'Clip-on tactile playback with zero notifications.',
    badge: 'Pure Motion',
    categorySlug: 'ipod-shuffle',
    accent: 'text-brand-blue',
  },
  {
    era: 'IPOD TOUCH LINE',
    title: 'Retina Pocket Companion',
    subtitle: 'Dedicated media power with seamless wireless sync.',
    badge: 'Multi-Touch',
    categorySlug: 'ipod-touch',
    accent: 'text-brand-orange',
  },
];

export function InteractiveClickWheelHero() {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const current = SHOWCASE_SLIDES[index];

  const prev = () => setIndex((i) => (i - 1 + SHOWCASE_SLIDES.length) % SHOWCASE_SLIDES.length);
  const next = () => setIndex((i) => (i + 1) % SHOWCASE_SLIDES.length);

  return (
    <div className="relative mx-auto w-[290px] sm:w-[320px] rounded-[36px] p-5 metallic-surface shadow-elevated border border-neutral-300/80 select-none">
      {/* Classic iPod Screen */}
      <div className="rounded-2xl bg-[#111317] p-4 border border-neutral-700 shadow-inner min-h-[178px] flex flex-col justify-between text-white">
        <div className="flex items-center justify-between text-[10px] font-mono text-neutral-400 border-b border-white/10 pb-2">
          <span className="inline-flex items-center gap-1.5">
            <span className={`w-1.5 h-1.5 rounded-full ${playing ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            RETROPODS OS
          </span>
          <span>
            {index + 1}/{SHOWCASE_SLIDES.length}
          </span>
        </div>

        <div className="py-3 space-y-1.5">
          <p className={`text-[10px] font-semibold tracking-widest uppercase ${current.accent}`}>
            {current.era}
          </p>
          <h3 className="text-lg font-bold leading-snug text-white">{current.title}</h3>
          <p className="text-xs text-neutral-300 leading-relaxed">{current.subtitle}</p>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/10 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-white/10 text-neutral-200 font-medium">
            {current.badge}
          </span>
          <Link
            to={`/shop?category=${current.categorySlug}`}
            className="text-brand-blue hover:underline font-medium"
          >
            Browse →
          </Link>
        </div>
      </div>

      {/* Tactile Click Wheel */}
      <div className="mt-6 flex justify-center">
        <div className="relative w-48 h-48 rounded-full click-wheel-ring border border-neutral-300 flex items-center justify-center">
          <button
            type="button"
            onClick={next}
            className="absolute top-3.5 text-[11px] font-bold tracking-widest text-neutral-600 hover:text-brand-black transition-colors"
            title="Cycle showcase"
          >
            MENU
          </button>

          <button
            type="button"
            onClick={prev}
            aria-label="Previous iPod line"
            className="absolute left-4 p-1.5 text-neutral-600 hover:text-brand-black transition-colors"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={next}
            aria-label="Next iPod line"
            className="absolute right-4 p-1.5 text-neutral-600 hover:text-brand-black transition-colors"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setPlaying((p) => !p)}
            aria-label="Toggle playback indicator"
            className="absolute bottom-3.5 p-1.5 text-neutral-600 hover:text-brand-black transition-colors inline-flex items-center"
          >
            {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          </button>

          {/* Center Click Button */}
          <Link
            to={`/shop?category=${current.categorySlug}`}
            aria-label={`Open ${current.era}`}
            className="w-16 h-16 rounded-full bg-white border border-neutral-300 shadow-subtle hover:scale-95 transition-transform flex items-center justify-center text-[10px] font-semibold tracking-wider text-neutral-500 hover:text-brand-blue"
          >
            OPEN
          </Link>
        </div>
      </div>
    </div>
  );
}
