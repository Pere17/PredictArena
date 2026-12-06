"use client";

import { useState } from "react";
import { ChevronDown } from "../ui/Icons";

const ITEMS = [
  { q: "Will I be charged again automatically?", a: "No. Each payment covers one month or one year, and nothing renews by itself. When your period ends you can simply pay again from your account page." },
  { q: "What payment methods are accepted?", a: "Payments go through Paystack: Visa, Mastercard and Verve cards, bank transfer and USSD. Prices are in Naira. PredictArena never sees or stores your card details." },
  { q: "Can I try it before paying?", a: "Yes. A free account gives you 3 football predictions every day, with no time limit and no card needed. Finished games always show what the model predicted." },
  { q: "What does unlimited mean?", a: "Every prediction we publish, in every sport, every day, with all match tabs open: markets, standings, line-ups and head-to-head. There's no daily cap." },
];

export function FAQ() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
      <div>
        <h3 className="font-display text-3xl font-bold tracking-tight text-ink">Frequently asked questions</h3>
        <p className="mt-3 text-muted">Still unsure? Our support team replies within a day at <a href="#contact" className="font-medium text-blue-ink hover:underline">Contact</a>.</p>
      </div>
      <div className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {ITEMS.map((it, i) => {
          const isOpen = open === i;
          return (
            <div key={it.q}>
              <h4>
                <button id={`faq-b-${i}`} aria-expanded={isOpen} aria-controls={`faq-p-${i}`} onClick={() => setOpen(isOpen ? null : i)} className="flex w-full items-center justify-between gap-4 px-5 py-5 text-left text-base font-semibold text-ink">
                  {it.q}
                  <ChevronDown className={`shrink-0 text-muted transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`} />
                </button>
              </h4>
              <div id={`faq-p-${i}`} role="region" aria-labelledby={`faq-b-${i}`} className="accordion" data-open={isOpen}>
                <div><p className="px-5 pb-5 text-sm leading-relaxed text-muted">{it.a}</p></div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
