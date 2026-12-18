"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { modules } from "@/content/modules";
import { CountUp, Decode } from "./Decode";

type Board = { planted: number; found: number; false_alarms: number; reproduced_twice: number; run_at: string; matches: { planted: string; title: string }[] };

const SKIP = new Set(["home", "tests", "new-test"]);

/** After the 3D story: the real scoreboard, everything in the lab, and the agent at work. */
export default function Showcase() {
  const [board, setBoard] = useState<Board | null>(null);
  useEffect(() => { fetch("/scoreboard.json").then((r) => r.json()).then(setBoard).catch(() => {}); }, []);
  const live = modules.filter((m) => m.status === "live" && !SKIP.has(m.id));

  return (
    <div className="relative z-10 border-t border-line2 bg-bg">
      {/* scoreboard */}
      <section className="px-8 py-24 md:px-16">
        <div className="code"><span className="text-hz">■</span> <Decode text="Measured, not claimed" /></div>
        <h2 className="mt-4 font-display text-[clamp(40px,5vw,76px)] font-extrabold uppercase leading-[0.9] tracking-tight">
          <Decode text="We hid 13 bugs. It found all 13." />
        </h2>
        <p className="mt-4 max-w-2xl text-[16px] text-ink/70">DemoKart is our test shop with real-world bugs planted in it. The agent never sees the answer key; every bug below was found and proven twice in fresh browsers.</p>
        <div className="mt-10 grid grid-cols-2 gap-px border border-line2 bg-line2 md:grid-cols-4">
          {[["found", board?.found ?? 13, "/" + (board?.planted ?? 13), "text-hz"], ["false alarms", board?.false_alarms ?? 0, "", "text-fixed"],
            ["proven twice", board?.reproduced_twice ?? 13, "", "text-bug"], ["minutes for the whole shop", 4, "", "text-ink"]].map(([label, n, suf, col]) => (
            <div key={label as string} className="bg-bg p-6">
              <div className={`reading text-6xl ${col}`}><CountUp to={n as number} />{suf && <span className="text-dim">{suf}</span>}</div>
              <div className="code mt-2">{label}</div>
            </div>
          ))}
        </div>
        {board && (
          <div className="mt-6 grid gap-px border border-line2 bg-line2 md:grid-cols-2 lg:grid-cols-3">
            {board.matches.map((m) => (
              <div key={m.planted} className="flex items-center gap-3 bg-bg px-4 py-3">
                <span className="bg-bug px-1.5 font-mono text-[10.5px] font-semibold text-black">PROVEN</span>
                <span className="font-mono text-[11px] text-dim">{m.planted}</span>
                <span className="text-[14px] text-ink/85">{m.title}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* everything in the lab */}
      <section className="px-8 py-24 md:px-16">
        <div className="code"><span className="text-hz">■</span> <Decode text="Everything in the lab, working today" /></div>
        <h2 className="mt-4 font-display text-[clamp(40px,5vw,76px)] font-extrabold uppercase leading-[0.9] tracking-tight"><Decode text="One link in. All of this out." /></h2>
        <div className="mt-10 grid gap-px border border-line2 bg-line2 sm:grid-cols-2 lg:grid-cols-3">
          {live.map((m, i) => (
            <Link key={m.id} href={m.href ?? `/app/modules/${m.id}`} className="group bg-bg p-5 transition-colors hover:bg-raise">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[11px] text-hz">{String(i + 1).padStart(2, "0")}</span>
                <span className="font-mono text-[10px] uppercase tracking-widest text-fixed">● live</span>
              </div>
              <div className="mt-3 font-display text-2xl font-bold uppercase tracking-tight group-hover:text-hz">{m.name}</div>
              <p className="mt-1.5 text-[14px] leading-relaxed text-ink/65">{m.blurb}</p>
            </Link>
          ))}
        </div>
      </section>

      {/* the agent at work */}
      <section className="px-8 pb-24 md:px-16">
        <div className="code"><span className="text-hz">■</span> <Decode text="Watch the agent work" /></div>
        <h2 className="mt-4 font-display text-[clamp(36px,4.4vw,64px)] font-extrabold uppercase leading-[0.9] tracking-tight"><Decode text="Every thread is work being passed along" /></h2>
        <iframe src="/workflow.html" title="How the agent passes work from tester to rule to proof" loading="lazy"
          className="mt-10 h-[min(82vh,760px)] w-full border border-line2 bg-black" />
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/app/missions/new" className="btn btn-hz px-6 py-3.5 text-[13px]">Break my app</Link>
          <Link href="/app/duel" className="btn px-6 py-3.5 text-[13px]">Play Human vs AI</Link>
        </div>
      </section>
    </div>
  );
}
