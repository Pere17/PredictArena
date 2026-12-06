import { Reveal } from "./ui/client";
import { EyeIcon, GridIcon, ShieldIcon } from "./ui/Icons";
import { SectionHeading, SportChip } from "./ui/primitives";

const PILLARS = [
  { icon: <GridIcon size={20} />, title: "Accessible", text: "Statistical analysis written for fans, not quants. Every number comes with a sentence explaining it." },
  { icon: <ShieldIcon size={20} />, title: "Unified", text: "Football, basketball, tennis and golf in one consistent interface, with one way of reading a prediction." },
  { icon: <EyeIcon size={20} />, title: "Transparent", text: "Our method is documented, and finished games keep their prediction on show, including the ones that missed." },
];

export function About() {
  return (
    <section id="about" aria-labelledby="about-h" className="relative py-12 sm:py-20 lg:py-28">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-2 lg:gap-20">
          {/* Imagery: composed visual (placeholder for brand photography) */}
          <Reveal>
            <div className="relative aspect-[5/4] overflow-hidden rounded-3xl border border-line bg-surface">
              <div className="absolute inset-0 grid-bg opacity-60" aria-hidden />
              <div className="absolute inset-0 bg-[radial-gradient(70%_60%_at_30%_20%,color-mix(in_oklab,var(--color-green)_25%,transparent),transparent),radial-gradient(60%_60%_at_80%_90%,color-mix(in_oklab,var(--color-blue)_25%,transparent),transparent)]" aria-hidden />
              <div className="absolute inset-0 grid grid-cols-2 gap-4 p-8 sm:p-12">
                {(["football", "basketball", "tennis", "golf"] as const).map((s, i) => (
                  <div key={s} className={`flex flex-col justify-between rounded-2xl border border-line bg-bg/60 p-4 backdrop-blur ${i % 2 ? "translate-y-6" : ""}`}>
                    <SportChip sport={s} size={44} />
                    <div>
                      <div className="mb-2 flex h-10 items-end gap-1" aria-hidden>
                        {[40, 65, 50, 80, 70, 95].map((h, j) => <span key={j} className="flex-1 rounded-t" style={{ height: `${h - i * 6}%`, background: `color-mix(in oklab, var(--color-${s}) ${40 + j * 10}%, transparent)` }} />)}
                      </div>
                      <p className="text-sm font-semibold capitalize text-ink">{s}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>

          <Reveal delay={120}>
            <SectionHeading eyebrow="About PredictArena" title={<span id="about-h">Built to make sport easier to understand</span>} />
            <div className="mt-6 space-y-4 text-base leading-relaxed text-ink-2 sm:text-lg">
              <p>PredictArena started as a question: why is good sports analysis either locked behind spreadsheets or buried under betting ads? We think fans deserve the same quality of information that clubs and analysts use, explained clearly.</p>
              <p>So we bring four sports together on one platform, apply the same honest statistical method to each, and show our working. When the model is unsure, we say so. When it misses, it stays on the record.</p>
            </div>
          </Reveal>
        </div>

        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {PILLARS.map((p, i) => (
            <Reveal key={p.title} delay={i * 90}>
              <div className="h-full rounded-2xl border border-line bg-surface p-6">
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-green/12 text-green-ink">{p.icon}</span>
                <h3 className="mt-4 font-display text-xl font-semibold text-ink">{p.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted">{p.text}</p>
              </div>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
