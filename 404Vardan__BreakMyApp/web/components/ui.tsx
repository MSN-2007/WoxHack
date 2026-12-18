"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Bug, Severity } from "@/lib/api";
import { bugState } from "@/lib/api";

/** The AI testers. Each keeps a crash-test-dummy number as a little flavour. */
export const PERSONAS: Record<string, { name: string; code: string; colour: string; blurb: string }> = {
  scout: { name: "Explorer", code: "S-00", colour: "#f2f0e6", blurb: "Visits every page and form to draw the map" },
  hacker: { name: "Hacker", code: "H-01", colour: "#b794f6", blurb: "Types things like -5, 99999999 and 10,000 letters into every box" },
  impatient: { name: "Impatient user", code: "I-02", colour: "#5cc8ff", blurb: "Double-clicks every button, then counts what it created" },
  grandparent: { name: "Confused grandparent", code: "G-03", colour: "#ff7ac6", blurb: "Sends empty forms and puts the wrong thing in every box" },
  api: { name: "Back-door tester", code: "A-04", colour: "#8fa2ff", blurb: "Skips the buttons and sends broken requests straight to your server" },
  promise: { name: "Promise checker", code: "P-06", colour: "#7ee0b0", blurb: "Reads what your site promises customers and checks the shop keeps it" },
  verifier: { name: "Double-checker", code: "V-05", colour: "#ffd400", blurb: "Repeats every problem twice in a fresh browser before calling it a bug" },
};

const SEV: Record<Severity, { label: string; cls: string }> = {
  critical: { label: "CRITICAL", cls: "bg-bug text-black" },
  high: { label: "HIGH", cls: "border border-bug text-bug" },
  medium: { label: "MEDIUM", cls: "border border-sus/70 text-sus" },
  low: { label: "LOW", cls: "border border-line2 text-dim" },
};

export function SeverityBadge({ severity }: { severity: Severity }) {
  const s = SEV[severity];
  return <span className={`inline-block px-1.5 py-[1px] font-mono text-[10px] font-semibold tracking-[0.12em] ${s.cls}`}>{s.label}</span>;
}

export function Dummy({ persona, showName = true }: { persona: string; showName?: boolean }) {
  const p = PERSONAS[persona] ?? { name: persona, code: "X-00", colour: "#8f8b7c" };
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[11px] tracking-wide" style={{ color: p.colour }}>
      <span className="px-1 py-[1px] text-[10px] font-semibold text-black" style={{ background: p.colour }}>{p.code}</span>
      {showName && <span className="uppercase">{p.name}</span>}
    </span>
  );
}

export function Verdict({ bug }: { bug: Bug }) {
  const s = bugState(bug);
  const map = {
    fixed: ["text-fixed", "■ FIXED"],
    broken: ["text-bug", bug.retest_status === "still_broken" ? "■ STILL BROKEN" : "■ PROVEN"],
    inconclusive: ["text-sus", "■ UNCLEAR"],
    suspected: ["text-sus", "■ NEEDS A LOOK"],
  }[s];
  return <span className={`font-mono text-[10.5px] font-semibold tracking-[0.12em] ${map[0]}`}>{map[1]}</span>;
}

export function Proof({ text }: { text: string }) {
  const [hit, total] = text.split("/").map(Number);
  return (
    <span className="inline-flex items-center gap-1.5 font-mono text-[10.5px] tracking-[0.12em] text-ink">
      <span className="flex gap-[3px]">
        {Array.from({ length: total || 2 }).map((_, i) => (
          <span key={i} className={`size-2.5 ${i < hit ? "bg-hz" : "border border-line2"}`} />
        ))}
      </span>
      BROKE {hit} OF {total || 2} TIMES
    </span>
  );
}

/** Counts towards the new value so a drop is visible. Coloured by how bad it is. */
export function useCountTo(value: number | null | undefined, ms = 800) {
  const [shown, setShown] = useState(value ?? 0);
  const from = useRef(shown);
  useEffect(() => {
    if (value == null) return;
    const start = performance.now(), a = from.current, b = value;
    let raf = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const v = Math.round(a + (b - a) * (1 - Math.pow(1 - k, 3)));
      setShown(v);
      from.current = v;
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return shown;
}

export const healthColour = (n: number | null | undefined) =>
  n == null ? "#8f8b7c" : n >= 80 ? "#3ddc84" : n >= 50 ? "#ffd400" : "#ff2e2e";

export function HealthReading({ score, size = 64 }: { score: number | null | undefined; size?: number }) {
  const shown = useCountTo(score);
  return (
    <span className="reading inline-flex items-baseline" style={{ fontSize: size, color: healthColour(score == null ? null : shown) }}>
      {score == null ? "--" : String(shown).padStart(2, "0")}
      <span className="ml-1 font-mono text-[0.2em] font-medium tracking-widest text-dim">/100</span>
    </span>
  );
}

/** 20 segments, like a crash-rating bar. */
export function HealthBar({ score }: { score: number | null | undefined }) {
  const shown = useCountTo(score);
  const lit = Math.round(((score == null ? 0 : shown) / 100) * 20);
  const c = healthColour(score == null ? null : shown);
  return (
    <div className="flex gap-[3px]">
      {Array.from({ length: 20 }).map((_, i) => (
        <span key={i} className="h-2 flex-1 transition-colors duration-300" style={{ background: i < lit ? c : "#262626" }} />
      ))}
    </div>
  );
}

export function Readout({ label, value, tone, sub }: { label: string; value: ReactNode; tone?: "bug" | "fixed" | "sus" | "hz"; sub?: ReactNode }) {
  const c = tone ? { bug: "text-bug", fixed: "text-fixed", sus: "text-sus", hz: "text-hz" }[tone] : "text-ink";
  return (
    <div className="border-l border-line px-5 py-4 first:border-l-0">
      <div className="code">{label}</div>
      <div className={`reading mt-2 text-[44px] ${c}`}>{value}</div>
      {sub && <div className="mt-1 font-mono text-[10.5px] text-dim">{sub}</div>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="panel relative overflow-hidden p-12 text-center">
      <div className="hazard absolute inset-x-0 top-0 h-1.5" />
      <div className="font-display text-3xl font-extrabold uppercase">{title}</div>
      {children && <div className="mt-2 text-dim">{children}</div>}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return (
    <div className="panel flex border-sus/60">
      <div className="hazard w-2 shrink-0" />
      <div className="p-4">
        <div className="code text-sus">Something went wrong</div>
        <div className="mt-1 font-mono text-xs text-ink/80">{message}</div>
      </div>
    </div>
  );
}

export function Loading({ label = "Loading" }: { label?: string }) {
  return <div className="flex items-center gap-2 p-6 font-mono text-xs uppercase tracking-widest text-dim"><Loader2 className="size-3.5 animate-spin text-hz" />{label}</div>;
}

/** Page masthead: a code line, a big condensed title, actions on the right. */
export function Masthead({ code, title, sub, children }: { code: string; title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
      <div className="min-w-0">
        <div className="code"><span className="text-hz">■</span> {code}</div>
        <h1 className="mt-2 font-display text-5xl font-extrabold uppercase leading-[0.9] tracking-tight">{title}</h1>
        {sub && <div className="mt-2 max-w-2xl text-dim">{sub}</div>}
      </div>
      {children && <div className="flex flex-wrap gap-2">{children}</div>}
    </header>
  );
}

export function RunState({ status }: { status: string }) {
  const live = !["completed", "cancelled", "failed"].includes(status);
  const c = status === "failed" ? "text-bug" : status === "completed" ? "text-fixed" : status === "cancelled" ? "text-dim" : "text-hz";
  return (
    <span className={`inline-flex items-center gap-1.5 font-mono text-[10.5px] font-semibold uppercase tracking-[0.14em] ${c}`}>
      <span className={`size-1.5 bg-current ${live ? "animate-blink" : ""}`} />{status}
    </span>
  );
}

/** "m_20261217_090654" → "Test · 17 Dec, 09:06" */
export function runCode(id: string) {
  const m = /^m_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})/.exec(id);
  if (!m) return id;
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(m[2]) - 1];
  return `Test · ${Number(m[3])} ${month}, ${m[4]}:${m[5]}`;
}
