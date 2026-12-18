"use client";

import { useEffect, useRef, useState } from "react";

const GLYPHS = "ABCDEFGHKMNPRSTUVWXYZ";

/**
 * Text that decodes itself: characters scramble through glyphs and lock in left to right
 * when the text scrolls into view. Screen readers get the real text straight away.
 */
export function Decode({ text, className, delay = 0, speed = 16, once = true }: {
  text: string; className?: string; delay?: number; speed?: number; once?: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text);   // real text first, so nothing is ever blank
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let timer: ReturnType<typeof setInterval> | undefined, start: ReturnType<typeof setTimeout> | undefined;
    const run = () => {
      if (reduce) { setShown(text); return; }
      let frame = 0;
      start = setTimeout(() => {
        timer = setInterval(() => {
          frame += 1;
          const locked = frame * Math.max(1, Math.round(text.length / 40));
          setShown(text.split("").map((ch, i) => (ch === " " || i < locked ? ch
            : i < locked + 2 ? GLYPHS[(i * 7 + frame * 3) % GLYPHS.length] : "\u00a0")).join(""));
          if (locked >= text.length) clearInterval(timer);
        }, speed);
      }, delay);
    };
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { run(); if (once) io.disconnect(); }
    }, { threshold: 0.4 });
    io.observe(el);
    return () => { io.disconnect(); clearInterval(timer); clearTimeout(start); };
  }, [text, delay, speed, once]);
  return <span ref={ref} className={className} aria-label={text}><span aria-hidden>{shown}</span></span>;
}

/** Cycles through lines, decoding each one in. */
export function Ticker({ lines, className, every = 3200 }: { lines: string[]; className?: string; every?: number }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setI((n) => (n + 1) % lines.length), every);
    return () => clearInterval(t);
  }, [lines.length, every]);
  return <Decode key={i} text={lines[i]} className={className} speed={18} once={false} />;
}

/** A number that counts up when it scrolls into view. */
export function CountUp({ to, className, ms = 1400 }: { to: number; className?: string; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / ms);
        setN(Math.round(to * (1 - (1 - k) ** 3)));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, { threshold: 0.5 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf); };
  }, [to, ms]);
  return <span ref={ref} className={className}>{n}</span>;
}
