/**
 * Cinematic sports collage, drawn as original SVG scenes (no stock photography yet).
 * Each panel: sport-tinted gradient, court/pitch geometry, a motion arc.
 */
const Panel = ({ tint, children, label }: { tint: string; children: React.ReactNode; label: string }) => (
  <div className="relative overflow-hidden" aria-label={label} role="img">
    <div className="absolute inset-0" style={{ background: `radial-gradient(120% 80% at 50% 0%, color-mix(in oklab, ${tint} 45%, #0a0f1c), #070b15 75%)` }} />
    <svg viewBox="0 0 200 400" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth="1.2">
      {children}
    </svg>
    <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-black/50" />
  </div>
);

export function Collage() {
  return (
    <div className="absolute inset-0 grid grid-cols-2 opacity-70 md:grid-cols-4 [mask-image:linear-gradient(to_bottom,black_55%,transparent)]" aria-hidden>
      <Panel tint="#2EB872" label="Football">
        <rect x="20" y="40" width="160" height="320" />
        <path d="M20 200h160" /><circle cx="100" cy="200" r="34" /><rect x="60" y="40" width="80" height="50" /><rect x="60" y="310" width="80" height="50" />
        <path d="M40 330C70 240 120 170 160 120" stroke="#2BE38B" strokeWidth="2" strokeDasharray="4 6" />
        <circle cx="160" cy="120" r="7" fill="#fff" stroke="none" />
      </Panel>
      <Panel tint="#E86C24" label="Basketball">
        <path d="M30 360V60h140v300" /><rect x="70" y="60" width="60" height="110" /><circle cx="100" cy="170" r="30" /><path d="M40 60v60a60 60 0 0 0 120 0V60" />
        <circle cx="100" cy="82" r="8" stroke="#E86C24" strokeWidth="2" />
        <path d="M50 330C70 200 90 130 100 92" stroke="#FFB27A" strokeWidth="2" strokeDasharray="4 6" />
        <circle cx="64" cy="250" r="9" fill="#E86C24" stroke="none" />
      </Panel>
      <Panel tint="#8FA111" label="Tennis">
        <path d="M40 40h120v320H40z" /><path d="M55 40v320M145 40v320M55 120h90M55 280h90M100 120v160" /><path d="M30 200h140" strokeWidth="2.4" />
        <path d="M70 330C90 260 130 220 120 150" stroke="#D6EF55" strokeWidth="2" strokeDasharray="4 6" />
        <circle cx="120" cy="150" r="6" fill="#D6EF55" stroke="none" />
      </Panel>
      <Panel tint="#22A6B3" label="Golf">
        {[60, 90, 120, 150].map((r) => <ellipse key={r} cx="100" cy="250" rx={r} ry={r * 0.45} strokeOpacity={0.6 - r / 400} />)}
        <path d="M110 250V110l40 16-40 16" stroke="#fff" strokeWidth="1.8" />
        <ellipse cx="110" cy="252" rx="6" ry="2.5" fill="#000" stroke="none" />
        <path d="M30 370C60 280 90 240 106 251" stroke="#5FE0EA" strokeWidth="2" strokeDasharray="4 6" />
      </Panel>
    </div>
  );
}
