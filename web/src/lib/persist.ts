"use client";

import { useSyncExternalStore } from "react";

/**
 * A tiny localStorage-backed store. Server render and the first client render use `initial`
 * (so hydration matches), then the saved value takes over. Syncs across tabs.
 */
export function createPersisted<T>(key: string, initial: T, isValid: (v: unknown) => boolean = () => true) {
  let value: T | undefined;
  const listeners = new Set<() => void>();

  const read = (): T => {
    if (value === undefined) {
      try {
        const raw = localStorage.getItem(key);
        const parsed: unknown = raw ? JSON.parse(raw) : undefined;
        value = parsed !== undefined && isValid(parsed) ? (parsed as T) : initial;
      } catch {
        value = initial;
      }
    }
    return value;
  };

  const set = (next: T | ((prev: T) => T)) => {
    value = typeof next === "function" ? (next as (p: T) => T)(read()) : next;
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* private mode: keep in memory */ }
    listeners.forEach((l) => l());
  };

  const subscribe = (l: () => void) => {
    listeners.add(l);
    const onStorage = (e: StorageEvent) => { if (e.key === key) { value = undefined; l(); } };
    window.addEventListener("storage", onStorage);
    return () => { listeners.delete(l); window.removeEventListener("storage", onStorage); };
  };

  function use() {
    const v = useSyncExternalStore(subscribe, read, () => initial);
    return [v, set] as const;
  }

  return { use, set, get: read };
}
