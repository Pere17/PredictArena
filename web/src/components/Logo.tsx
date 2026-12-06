/** PredictArena mark: an arena oval cut by a rising data line. Original artwork. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden>
      <defs>
        <linearGradient id="pa-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2BE38B" />
          <stop offset="1" stopColor="#4BA3FF" />
        </linearGradient>
      </defs>
      <rect x="1" y="1" width="38" height="38" rx="11" fill="#0E1729" stroke="url(#pa-g)" strokeWidth="1.5" />
      <ellipse cx="20" cy="22" rx="13" ry="8" fill="none" stroke="rgba(255,255,255,.22)" strokeWidth="1.5" />
      <path d="M7 27 15 20l5 4 6-9 7-5" fill="none" stroke="url(#pa-g)" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="33" cy="10" r="2.6" fill="#2BE38B" />
    </svg>
  );
}

export function Logo({ size = 32, showText = true }: { size?: number; showText?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark size={size} />
      {showText && (
        <span className="font-display text-[19px] font-bold tracking-tight text-ink">
          Predict<span className="text-green-ink">Arena</span>
        </span>
      )}
    </span>
  );
}
