"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { CornerDownLeft, Search } from "lucide-react";
import { moduleHref, modules, PLACE_LABEL } from "@/content/modules";

const EVENT = "bma:search";
/** Opens the search box from anywhere (the sidebar button uses this). */
export const openSearch = () => window.dispatchEvent(new Event(EVENT));

/** Ctrl+K: finds any screen or feature, and says where it lives. */
export default function SearchPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [at, setAt] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const show = () => { setOpen(true); setQ(""); setAt(0); };
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); show(); }
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener(EVENT, show);
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener(EVENT, show); window.removeEventListener("keydown", key); };
  }, []);
  useEffect(() => { if (open) setTimeout(() => input.current?.focus(), 0); }, [open]);

  const results = useMemo(() => {
    const t = q.trim().toLowerCase();
    return modules.filter((m) => !t || `${m.name} ${m.blurb} ${PLACE_LABEL[m.place]}`.toLowerCase().includes(t));
  }, [q]);

  if (!open) return null;
  const go = (i: number) => { const m = results[i]; if (!m) return; setOpen(false); router.push(moduleHref(m)); };

  return (
    <div className="fixed inset-0 z-50 grid place-items-start bg-black/70 pt-[12vh] backdrop-blur-[2px]" onMouseDown={() => setOpen(false)}>
      <div className="mx-auto w-[min(640px,92vw)] animate-enter border border-line2 bg-panel shadow-[0_30px_80px_-20px_rgba(0,0,0,0.9)]" onMouseDown={(e) => e.stopPropagation()}>
        <div className="hazard h-1" />
        <div className="flex items-center gap-3 border-b border-line px-4">
          <Search className="size-4 text-hz" />
          <input ref={input} value={q} placeholder="Search screens and features…" aria-label="Search"
            onChange={(e) => { setQ(e.target.value); setAt(0); }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") { e.preventDefault(); setAt((a) => Math.min(a + 1, results.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setAt((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter") go(at);
            }}
            className="flex-1 bg-transparent py-4 text-[15px] outline-none placeholder:text-faint" />
          <kbd className="border border-line2 px-1.5 font-mono text-[10px] text-faint">Esc</kbd>
        </div>
        <ul className="max-h-[52vh] overflow-y-auto py-1.5">
          {results.length === 0 && <li className="px-4 py-6 text-center text-dim">Nothing matches “{q}”.</li>}
          {results.map((m, i) => (
            <li key={m.id}>
              <button onMouseEnter={() => setAt(i)} onClick={() => go(i)}
                className={`flex w-full items-center gap-3 px-4 py-2.5 text-left ${i === at ? "bg-raise" : ""}`}>
                <span className={`w-1 self-stretch ${i === at ? "bg-hz" : "bg-transparent"}`} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="font-medium">{m.name}</span>
                    {m.status !== "live" && <span className="border border-line2 px-1 font-mono text-[9px] uppercase tracking-widest text-dim">soon</span>}
                  </span>
                  <span className="block truncate text-[12.5px] text-dim">{m.blurb}</span>
                </span>
                <span className="code shrink-0 text-[9.5px] text-faint">{PLACE_LABEL[m.place]}</span>
                {i === at && <CornerDownLeft className="size-3.5 text-dim" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
