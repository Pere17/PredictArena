"use client";

import { useId, useState } from "react";
import { logIn } from "@/lib/account";
import { EyeIcon } from "../ui/Icons";

const USERNAME_RE = /^[a-z0-9_]{3,20}$/;

/**
 * Username + password sign-up / log-in. The same accounts work in the PredictArena
 * Python app. No email is asked for, so there is nothing to verify or leak.
 */
export function AuthForm({ initialMode = "signup", onDone, compact = false }: { initialMode?: "signup" | "login"; onDone?: () => void; compact?: boolean }) {
  const [mode, setMode] = useState(initialMode);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const uid = useId();

  const name = username.trim().toLowerCase();
  const userOk = mode === "login" ? name.length > 0 : USERNAME_RE.test(name);
  const passOk = mode === "login" ? password.length > 0 : password.length >= 8;

  const submit = async () => {
    setTried(true);
    setError(null);
    if (!userOk || !passOk) return;
    setBusy(true);
    const err = await logIn(mode, name, password);
    setBusy(false);
    if (err) setError(err);
    else onDone?.();
  };

  const input = "h-12 w-full rounded-xl border border-line bg-bg/60 px-4 text-ink outline-none placeholder:text-muted focus:border-blue aria-[invalid=true]:border-red";
  return (
    <div>
      <div role="tablist" aria-label="Account" className="mb-5 grid grid-cols-2 rounded-xl bg-surface-2 p-1 text-sm font-semibold">
        {(["signup", "login"] as const).map((m) => (
          <button key={m} role="tab" type="button" aria-selected={mode === m} onClick={() => { setMode(m); setError(null); setTried(false); }}
            className={`h-10 rounded-lg transition-colors ${mode === m ? "bg-surface text-ink shadow ring-1 ring-line" : "text-muted hover:text-ink"}`}>
            {m === "signup" ? "Create account" : "Log in"}
          </button>
        ))}
      </div>
      <form noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
        <div>
          <label htmlFor={`${uid}-u`} className="mb-1.5 block text-sm font-medium text-ink">Username</label>
          <input id={`${uid}-u`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" autoCapitalize="none" spellCheck={false}
            aria-invalid={tried && !userOk} aria-describedby={`${uid}-uh`} className={input} placeholder="e.g. ada_ok" data-autofocus />
          <p id={`${uid}-uh`} className={`mt-1 text-xs ${tried && !userOk ? "text-red" : "text-muted"}`}>
            {mode === "signup" ? "3 to 20 characters: lowercase letters, numbers and _." : tried && !userOk ? "Enter your username." : " "}
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-p`} className="mb-1.5 block text-sm font-medium text-ink">Password</label>
          <div className="relative">
            <input id={`${uid}-p`} type={show ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} aria-invalid={tried && !passOk} aria-describedby={`${uid}-ph`} className={`${input} pr-12`} />
            <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}
              className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:text-ink"><EyeIcon size={17} /></button>
          </div>
          <p id={`${uid}-ph`} className={`mt-1 text-xs ${tried && !passOk ? "text-red" : "text-muted"}`}>
            {mode === "signup" ? "At least 8 characters." : tried && !passOk ? "Enter your password." : " "}
          </p>
        </div>
        {error && <p role="alert" className="rounded-xl border border-red/30 bg-red/10 px-3 py-2.5 text-sm text-ink">{error}</p>}
        <button type="submit" disabled={busy} className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-green text-sm font-bold text-on-accent transition-transform enabled:hover:-translate-y-0.5 disabled:opacity-70">
          {busy && <span className="h-4 w-4 animate-spin rounded-full border-2 border-on-accent/30 border-t-on-accent" aria-hidden />}
          {mode === "signup" ? "Create free account" : "Log in"}
        </button>
        {!compact && (
          <p className="text-center text-xs text-muted">
            {mode === "signup" ? "Free accounts get 3 football predictions a day. No email needed." : "Same account as the PredictArena app."}
          </p>
        )}
      </form>
    </div>
  );
}
