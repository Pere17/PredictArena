"use client";

import { useState } from "react";
import { Logo } from "./Logo";
import { useApp, useNow, scrollToId } from "./AppState";
import { ArrowRight, InstagramIcon, LinkedinIcon, MailIcon, TiktokIcon, XSocial, YoutubeIcon } from "./ui/Icons";
import { Collage } from "./hero/Collage";

export function FinalCTA() {
  const { openCheckout } = useApp();
  const [sent, setSent] = useState(false);
  return (
    <section aria-labelledby="cta-h" className="px-4 py-20 sm:px-6 sm:py-24 lg:px-8">
      <div className="relative mx-auto max-w-[1440px] overflow-hidden rounded-[32px] border border-line">
        <div className="absolute inset-0 opacity-60"><Collage /></div>
        <div className="absolute inset-0 bg-[linear-gradient(110deg,color-mix(in_oklab,var(--color-bg)_92%,transparent)_20%,color-mix(in_oklab,#0b3b2a_80%,transparent)_60%,color-mix(in_oklab,#0b2a4d_85%,transparent))]" />
        <div className="relative grid gap-10 p-8 sm:p-12 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-center lg:p-16">
          <div>
            <h2 id="cta-h" className="font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl">Ready to See the Game Differently?</h2>
            <p className="mt-4 max-w-lg text-lg text-slate-300">Join fans who read every fixture with data, not guesswork. Start free, upgrade when you&apos;re ready.</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <button onClick={() => scrollToId("predictions")} className="inline-flex h-12 items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-6 font-semibold text-white backdrop-blur hover:border-white/50">Explore Predictions</button>
              <button onClick={() => openCheckout("pro")} className="inline-flex h-12 items-center gap-2 rounded-xl bg-green px-6 font-bold text-[#04110a] shadow-[0_10px_40px_-10px_rgba(43,227,139,.7)] transition-transform hover:-translate-y-0.5">See plans <ArrowRight size={18} /></button>
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-black/30 p-6 backdrop-blur">
            <p className="flex items-center gap-2 font-display text-lg font-semibold text-white"><MailIcon size={20} />The Matchday Brief</p>
            <p className="mt-1 text-sm text-slate-300">The week&apos;s highest-confidence predictions and one deep-dive, every Friday.</p>
            <form className="mt-4 flex flex-col gap-2 sm:flex-row" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
              <label className="sr-only" htmlFor="nl-email">Email address</label>
              <input id="nl-email" type="email" required placeholder="Your email" className="h-12 flex-1 rounded-xl border border-white/15 bg-black/30 px-4 text-white outline-none placeholder:text-slate-400 focus:border-green" />
              <button className="h-12 rounded-xl bg-white px-5 text-sm font-bold text-[#0a0f1c] hover:bg-slate-100">Subscribe</button>
            </form>
            <p role="status" className="mt-2 h-4 text-xs text-slate-300">{sent ? "Thanks! (Preview: sign-ups are saved once the newsletter service is connected.)" : "No spam. Unsubscribe anytime."}</p>
          </div>
        </div>
      </div>
    </section>
  );
}

const COLS = [
  { title: "Platform", links: [["Predictions", "predictions"], ["Sports", "sports"], ["Insights", "insights"], ["Aviator Simulator", "simulator"], ["Pricing", "pricing"]] },
  { title: "Sports", links: [["Football", "predictions"], ["Basketball", "predictions"], ["Tennis", "predictions"], ["Golf", "predictions"]] },
  { title: "Company", links: [["About", "about"], ["Why PredictArena", "why"], ["Methodology", "insights"], ["Contact", "contact"]] },
];

export function Footer() {
  const { showSport } = useApp();
  const now = useNow();
  const sportMap: Record<string, "football" | "basketball" | "tennis" | "golf"> = { Football: "football", Basketball: "basketball", Tennis: "tennis", Golf: "golf" };
  return (
    <footer id="contact" className="border-t border-line bg-bg-2">
      <div className="mx-auto max-w-[1440px] px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-12 lg:grid-cols-[minmax(0,1.4fr)_repeat(3,minmax(0,1fr))]">
          <div>
            <Logo />
            <p className="mt-3 font-display text-sm font-semibold text-green-ink">Where Sports Meet Intelligence</p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted">Multi-sport predictions and analytics for football, basketball, tennis and golf.</p>
            <p className="mt-4 text-sm text-ink-2">hello@predictarena.example</p>
            <ul className="mt-5 flex gap-2" aria-label="Social media">
              {[[XSocial, "X"], [InstagramIcon, "Instagram"], [YoutubeIcon, "YouTube"], [TiktokIcon, "TikTok"], [LinkedinIcon, "LinkedIn"]].map(([Icon, label]) => {
                const I = Icon as typeof XSocial;
                return <li key={label as string}><a href="#contact" aria-label={`PredictArena on ${label}`} className="grid h-10 w-10 place-items-center rounded-xl border border-line text-muted transition-colors hover:border-line-strong hover:text-ink"><I size={17} /></a></li>;
              })}
            </ul>
          </div>
          {COLS.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <p className="text-xs font-semibold uppercase tracking-wider text-muted">{c.title}</p>
              <ul className="mt-4 space-y-2.5">
                {c.links.map(([label, id]) => (
                  <li key={label}>
                    <a href={`#${id}`} onClick={(e) => { e.preventDefault(); if (sportMap[label]) showSport(sportMap[label]); else scrollToId(id); }} className="text-sm text-ink-2 transition-colors hover:text-ink">{label}</a>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        <div className="mt-14 flex flex-col gap-4 border-t border-line pt-8 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-muted">© {now.getTime() ? now.getFullYear() : 2026} PredictArena. All rights reserved.</p>
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
            {["Pricing", "Terms of Service", "Privacy Policy", "Refund Policy"].map((l) => (
              <li key={l}><a href={l === "Pricing" ? "#pricing" : "#contact"} className="hover:text-ink">{l}</a></li>
            ))}
          </ul>
        </div>
        <p className="mt-6 max-w-4xl text-xs leading-relaxed text-muted">
          <b className="text-ink-2">Disclaimer:</b> Predictions and analysis on PredictArena are for informational and entertainment purposes only. PredictArena is not a betting operator, does not accept wagers and does not offer odds. Past accuracy does not guarantee future results. Each payment covers one month or one year and does not renew automatically.</p>
      </div>
    </footer>
  );
}
