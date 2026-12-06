/** Simplified SVG flags (Windows does not render flag emoji). viewBox 30x20. */
const V = (a: string, b: string, c: string) => (<><rect width="10" height="20" fill={a} /><rect x="10" width="10" height="20" fill={b} /><rect x="20" width="10" height="20" fill={c} /></>);
const H = (a: string, b: string, c: string) => (<><rect width="30" height="6.67" fill={a} /><rect y="6.67" width="30" height="6.67" fill={b} /><rect y="13.33" width="30" height="6.67" fill={c} /></>);
const Nordic = (bg: string, cross: string, inner?: string) => (
  <><rect width="30" height="20" fill={bg} /><rect x="8" width="5" height="20" fill={cross} /><rect y="7.5" width="30" height="5" fill={cross} />
    {inner && <><rect x="9.25" width="2.5" height="20" fill={inner} /><rect y="8.75" width="30" height="2.5" fill={inner} /></>}</>
);

const FLAGS: Record<string, React.ReactNode> = {
  ITA: V("#009246", "#fff", "#CE2B37"),
  FRA: V("#0055A4", "#fff", "#EF4135"),
  BEL: V("#1a1a1a", "#FDDA24", "#EF3340"),
  IRL: V("#169B62", "#fff", "#FF883E"),
  GER: H("#1a1a1a", "#DD0000", "#FFCE00"),
  NED: H("#AE1C28", "#fff", "#21468B"),
  AUT: H("#ED2939", "#fff", "#ED2939"),
  ARG: H("#74ACDF", "#fff", "#74ACDF"),
  ESP: <><rect width="30" height="20" fill="#AA151B" /><rect y="5" width="30" height="10" fill="#F1BF00" /></>,
  POL: <><rect width="30" height="10" fill="#fff" /><rect y="10" width="30" height="10" fill="#DC143C" /></>,
  MON: <><rect width="30" height="10" fill="#CE1126" /><rect y="10" width="30" height="10" fill="#fff" /></>,
  ENG: <><rect width="30" height="20" fill="#fff" /><rect x="13" width="4" height="20" fill="#CE1124" /><rect y="8" width="30" height="4" fill="#CE1124" /></>,
  SWE: Nordic("#006AA7", "#FECC00"),
  NOR: Nordic("#BA0C2F", "#fff", "#00205B"),
  SUI: <><rect width="30" height="20" fill="#DA291C" /><rect x="13" y="4" width="4" height="12" fill="#fff" /><rect x="9" y="8" width="12" height="4" fill="#fff" /></>,
  JPN: <><rect width="30" height="20" fill="#fff" /><circle cx="15" cy="10" r="5.5" fill="#BC002D" /></>,
  TUR: <><rect width="30" height="20" fill="#E30A17" /><circle cx="12" cy="10" r="5" fill="#fff" /><circle cx="13.3" cy="10" r="4" fill="#E30A17" /><circle cx="18.5" cy="10" r="1.6" fill="#fff" /></>,
  GRE: <><rect width="30" height="20" fill="#0D5EAF" />{[1, 3, 5, 7].map((i) => <rect key={i} y={i * 2.22} width="30" height="2.22" fill="#fff" />)}<rect width="11" height="11.1" fill="#0D5EAF" /><rect x="4.4" width="2.2" height="11.1" fill="#fff" /><rect y="4.45" width="11" height="2.2" fill="#fff" /></>,
  CZE: <><rect width="30" height="10" fill="#fff" /><rect y="10" width="30" height="10" fill="#D7141A" /><path d="M0 0 15 10 0 20Z" fill="#11457E" /></>,
  CAN: <><rect width="30" height="20" fill="#fff" /><rect width="7.5" height="20" fill="#D80621" /><rect x="22.5" width="7.5" height="20" fill="#D80621" /><path d="m15 5 1.5 3 2-1-1 4 1.5-1-3 5-3-5 1.5 1-1-4 2 1L15 5Z" fill="#D80621" /></>,
  BRA: <><rect width="30" height="20" fill="#009C3B" /><path d="M15 3 27 10 15 17 3 10Z" fill="#FFDF00" /><circle cx="15" cy="10" r="4" fill="#002776" /></>,
  USA: <><rect width="30" height="20" fill="#fff" />{[0, 2, 4, 6, 8, 10, 12].map((i) => <rect key={i} y={i * 1.54} width="30" height="1.54" fill="#B22234" />)}<rect width="13" height="10.8" fill="#3C3B6E" /></>,
  GBR: <><rect width="30" height="20" fill="#012169" /><path d="M0 0 30 20M30 0 0 20" stroke="#fff" strokeWidth="4" /><path d="M0 0 30 20M30 0 0 20" stroke="#C8102E" strokeWidth="1.5" /><rect x="12" width="6" height="20" fill="#fff" /><rect y="7" width="30" height="6" fill="#fff" /><rect x="13.3" width="3.4" height="20" fill="#C8102E" /><rect y="8.3" width="30" height="3.4" fill="#C8102E" /></>,
  AUS: <><rect width="30" height="20" fill="#012169" /><rect width="13" height="9" fill="#24418f" /><path d="M0 0 13 9M13 0 0 9" stroke="#fff" strokeWidth="1.6" /><rect x="5.5" width="2" height="9" fill="#C8102E" /><rect y="3.5" width="13" height="2" fill="#C8102E" />{[[22, 5], [25, 9], [20, 11], [22, 16], [7, 15]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.1" fill="#fff" />)}</>,
  EUR: <><rect width="30" height="20" fill="#003399" />{Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * Math.PI * 2; return <circle key={i} cx={15 + Math.cos(a) * 6} cy={10 + Math.sin(a) * 6} r="0.9" fill="#FFCC00" />; })}</>,
};

const NAMES: Record<string, string> = { ITA: "Italy", FRA: "France", BEL: "Belgium", IRL: "Ireland", GER: "Germany", NED: "Netherlands", AUT: "Austria", ARG: "Argentina", ESP: "Spain", POL: "Poland", MON: "Monaco", ENG: "England", SWE: "Sweden", NOR: "Norway", SUI: "Switzerland", JPN: "Japan", TUR: "Türkiye", GRE: "Greece", CZE: "Czechia", CAN: "Canada", BRA: "Brazil", USA: "United States", GBR: "Great Britain", AUS: "Australia", EUR: "Europe" };

export function Flag({ code, className = "" }: { code: string; className?: string }) {
  return (
    <svg viewBox="0 0 30 20" className={`inline-block h-3 w-[18px] shrink-0 rounded-[2px] ring-1 ring-black/20 ${className}`} role="img" aria-label={NAMES[code] ?? code}>
      {FLAGS[code] ?? <rect width="30" height="20" fill="#64748b" />}
    </svg>
  );
}
