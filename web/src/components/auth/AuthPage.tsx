"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAccount } from "@/lib/account";
import { AuthForm } from "./AuthForm";
import { LogoMark } from "../Logo";
import { CheckIcon } from "../ui/Icons";

/** Only same-site paths are allowed as a return address. */
function nextPath(): string {
  if (typeof window === "undefined") return "/";
  const n = new URLSearchParams(window.location.search).get("next") ?? "";
  return n.startsWith("/") && !n.startsWith("//") ? n : "/#predictions";
}

export function AuthPage({ mode }: { mode: "login" | "signup" }) {
  const acc = useAccount();
  const go = () => window.location.assign(nextPath());

  // Already logged in (e.g. opened /login in a second tab): carry on.
  useEffect(() => { if (acc.status === "user") window.location.replace(nextPath()); }, [acc.status]);

  return (
    <section className="relative isolate overflow-hidden">
      <div className="grid-bg absolute inset-0 -z-10 opacity-40" aria-hidden />
      <div className="mx-auto grid max-w-5xl items-center gap-10 px-4 py-14 sm:px-6 md:grid-cols-2 lg:py-20">
        <div className="hidden md:block">
          <LogoMark size={44} />
          <h1 className="mt-6 font-display text-4xl font-bold tracking-tight text-ink">{mode === "login" ? "Welcome back" : "Join PredictArena"}</h1>
          <p className="mt-3 text-ink-2">One account for the website and the PredictArena app. Just a username and a password.</p>
          <ul className="mt-8 space-y-3 text-sm text-ink-2">
            {["3 free football predictions every day", "The model's reasoning behind every pick", "Track record: finished games show what we predicted", "Upgrade to Pro any time for all four sports"].map((t) => (
              <li key={t} className="flex items-center gap-2.5"><span className="grid h-5 w-5 place-items-center rounded-full bg-green/15 text-green-ink"><CheckIcon size={12} /></span>{t}</li>
            ))}
          </ul>
        </div>
        <div className="rounded-3xl border border-line bg-surface p-6 shadow-[0_30px_80px_-40px_rgba(0,0,0,.7)] sm:p-8">
          <h1 className="mb-5 font-display text-2xl font-bold text-ink md:hidden">{mode === "login" ? "Welcome back" : "Join PredictArena"}</h1>
          <AuthForm initialMode={mode} onDone={go} />
          <p className="mt-6 text-center text-xs text-muted">By continuing you agree to the <Link href="/#contact" className="text-blue-ink hover:underline">Terms</Link> and <Link href="/#contact" className="text-blue-ink hover:underline">Privacy Policy</Link>. Predictions are for information and entertainment only.</p>
        </div>
      </div>
    </section>
  );
}
