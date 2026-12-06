import { Reveal } from "./ui/client";
import { ChartIcon, ClockIcon, EyeIcon, GridIcon, LayersIcon, TargetIcon } from "./ui/Icons";
import { SectionHeading } from "./ui/primitives";

const FEATURES = [
  { icon: <LayersIcon size={22} />, title: "Multi-Sport Coverage", text: "Football, basketball, tennis and golf: 50+ leagues and tours in one place, with one consistent card design." },
  { icon: <ChartIcon size={22} />, title: "Accessible Analytics", text: "xG, net rating, serve efficiency and strokes gained, translated into plain-English reasoning." },
  { icon: <EyeIcon size={22} />, title: "Transparent Methodology", text: "We publish how the models work and what data they use. No black boxes, no hype." },
  { icon: <GridIcon size={22} />, title: "Intuitive Design", text: "Find a fixture in two taps. Expand any card for markets, standings, line-ups and head-to-head." },
  { icon: <TargetIcon size={22} />, title: "Performance Tracking", text: "Finished games keep their prediction on show, hits and misses alike. Pro and Premium members also get the accuracy record for every sport.", gold: true },
  { icon: <ClockIcon size={22} />, title: "Daily Updates", text: "Fresh predictions every morning, with line-up and injury changes reflected before kick-off." },
];

export function FeatureCard({ icon, title, text, gold }: { icon: React.ReactNode; title: string; text: string; gold?: boolean }) {
  return (
    <div className="group h-full rounded-2xl border border-line bg-surface p-6 transition-all duration-300 hover:-translate-y-1 hover:border-line-strong">
      <span className={`grid h-12 w-12 place-items-center rounded-xl transition-transform group-hover:scale-110 ${gold ? "bg-gold/15 text-gold-ink" : "bg-blue/12 text-blue-ink"}`}>{icon}</span>
      <h3 className="mt-5 font-display text-lg font-semibold text-ink">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
    </div>
  );
}

export function WhyUs() {
  return (
    <section id="why" aria-labelledby="why-h" className="py-12 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <Reveal><SectionHeading center eyebrow="Why PredictArena" title={<span id="why-h">Serious analysis, made simple</span>} sub="Everything you need to read a match properly, and nothing you don't." /></Reveal>
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f, i) => <Reveal key={f.title} delay={(i % 3) * 80}><FeatureCard {...f} /></Reveal>)}
        </div>
      </div>
    </section>
  );
}
