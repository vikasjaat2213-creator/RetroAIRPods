export function RetroPodsLogo({
  dark = false,
  size = 'md',
}: {
  dark?: boolean;
  size?: 'sm' | 'md' | 'lg';
}) {
  const iconSize = size === 'sm' ? 28 : size === 'lg' ? 40 : 32;
  const textSize =
    size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id="rpSilver" x1="6" y1="4" x2="42" y2="44" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#E6E9EF" />
            <stop offset="100%" stopColor="#CFD4DE" />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="42"
          height="42"
          rx="13"
          fill={dark ? '#1D1D1F' : '#111111'}
        />
        <circle cx="24" cy="24" r="15.5" fill="url(#rpSilver)" />
        <circle cx="24" cy="24" r="5.5" fill="#111111" />
        {/* Click-wheel cardinal accents: electric blue top + retro orange play/next */}
        <circle cx="24" cy="12" r="1.7" fill="#0071E3" />
        <circle cx="36" cy="24" r="1.7" fill="#FF6B1A" />
        <circle cx="12" cy="24" r="1.4" fill="#6E6E73" />
        <circle cx="24" cy="36" r="1.4" fill="#6E6E73" />
      </svg>
      <span
        className={`font-bold tracking-[0.14em] uppercase ${textSize} ${
          dark ? 'text-white' : 'text-brand-black'
        }`}
      >
        RETRO<span className="text-brand-blue">PODS</span>
      </span>
    </span>
  );
}
