"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";

/** A club crest or league emblem; shows `fallback` (the monogram badge) if the image is missing. */
export function Crest({ src, size, fallback, rounded = false }: { src: string; size: number; fallback: ReactNode; rounded?: boolean }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <>{fallback}</>;
  return (
    <span className={`relative inline-grid shrink-0 place-items-center ${rounded ? "rounded-lg bg-white/90 p-[3px]" : ""}`} style={{ width: size, height: size }} aria-hidden>
      <Image src={src} alt="" width={size} height={size} unoptimized loading="lazy" onError={() => setFailed(true)}
        className="h-full w-full object-contain [filter:drop-shadow(0_0_1px_rgba(255,255,255,.35))]" />
    </span>
  );
}
