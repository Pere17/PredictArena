"use client";

import { useEffect, useRef } from "react";

/** Animated particle grid with travelling "data pulses". Static when reduced motion is on. */
export function DataField() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = ref.current!;
    const ctx = c.getContext("2d")!;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let w = 0, h = 0, raf = 0;
    const gap = 36;
    type Pulse = { x: number; y: number; dir: 0 | 1; speed: number; len: number; hue: string };
    let pulses: Pulse[] = [];
    const hues = ["43,227,139", "75,163,255"];

    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = c.offsetWidth; h = c.offsetHeight;
      c.width = w * dpr; c.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      pulses = Array.from({ length: Math.round(w / 90) }, spawn);
    };
    function spawn(): Pulse {
      const dir = Math.random() < 0.5 ? 0 : 1;
      return {
        dir,
        x: dir === 0 ? -80 : Math.round((Math.random() * w) / gap) * gap,
        y: dir === 1 ? -80 - Math.random() * h : Math.round((Math.random() * h) / gap) * gap,
        speed: 0.6 + Math.random() * 1.4, len: 60 + Math.random() * 90, hue: hues[Math.random() < 0.7 ? 0 : 1],
      };
    }
    const draw = (t: number) => {
      ctx.clearRect(0, 0, w, h);
      for (let x = gap / 2; x < w; x += gap)
        for (let y = gap / 2; y < h; y += gap) {
          const tw = reduced ? 0.5 : 0.5 + 0.5 * Math.sin(t / 1400 + x * 0.05 + y * 0.03);
          ctx.fillStyle = `rgba(148,163,184,${0.08 + tw * 0.14})`;
          ctx.fillRect(x, y, 1.6, 1.6);
        }
      for (const p of pulses) {
        const g = p.dir === 0 ? ctx.createLinearGradient(p.x - p.len, 0, p.x, 0) : ctx.createLinearGradient(0, p.y - p.len, 0, p.y);
        g.addColorStop(0, `rgba(${p.hue},0)`); g.addColorStop(1, `rgba(${p.hue},.55)`);
        ctx.strokeStyle = g; ctx.lineWidth = 1.2; ctx.beginPath();
        if (p.dir === 0) { ctx.moveTo(p.x - p.len, p.y + gap / 2); ctx.lineTo(p.x, p.y + gap / 2); }
        else { ctx.moveTo(p.x + gap / 2, p.y - p.len); ctx.lineTo(p.x + gap / 2, p.y); }
        ctx.stroke();
        if (!reduced) {
          if (p.dir === 0) p.x += p.speed; else p.y += p.speed;
          if (p.x - p.len > w || p.y - p.len > h) Object.assign(p, spawn());
        }
      }
      if (!reduced) raf = requestAnimationFrame(draw);
    };
    resize();
    raf = requestAnimationFrame(draw);
    window.addEventListener("resize", resize);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", resize); };
  }, []);

  return <canvas ref={ref} className="absolute inset-0 h-full w-full" aria-hidden />;
}
