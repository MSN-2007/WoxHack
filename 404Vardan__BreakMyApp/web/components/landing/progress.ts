"use client";

import { useEffect } from "react";

/**
 * Page scroll as 0..1. `target` follows the scrollbar; `current` is eased towards it inside the
 * 3D frame loop, so the scene glides instead of jumping. Shared by the HTML and the canvas.
 */
export const progress = { target: 0, current: 0 };

export function useWindowProgress() {
  useEffect(() => {
    const read = () => {
      // the 3D story runs over the scroll steps only; the sections after it scroll over a still scene
      const end = document.getElementById("story-end");
      const max = (end ? end.offsetTop : document.documentElement.scrollHeight) - window.innerHeight;
      progress.target = max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0;
    };
    read();
    window.addEventListener("scroll", read, { passive: true });
    window.addEventListener("resize", read);
    return () => { window.removeEventListener("scroll", read); window.removeEventListener("resize", read); };
  }, []);
}

/** 0 before `a`, 1 after `b`, eased in between. */
export function seg(p: number, a: number, b: number) {
  const t = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Two quick pulses across [a, b]: the "it broke twice" beat. */
export function twice(p: number, a: number, b: number) {
  if (p < a || p > b) return 0;
  const t = (p - a) / (b - a);
  return Math.max(0, Math.sin(t * Math.PI * 4)) ** 2;
}
