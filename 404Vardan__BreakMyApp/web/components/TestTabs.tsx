"use client";

import Link from "next/link";
import { useParams, usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { RunState, runCode } from "./ui";

/** The bar on top of every test: which test this is, and its tabs. */
export default function TestTabs() {
  const { id } = useParams<{ id: string }>();
  const path = usePathname();
  const real = id === "latest" ? null : id;
  const mission = useLoad(() => (real ? api.mission(real) : Promise.resolve(null)), [real], 4000);
  const bugs = useLoad(() => (real ? api.bugs({ mission_id: real }) : Promise.resolve([])), [real], 6000);
  const base = `/app/missions/${id}`;
  const tabs = [
    { href: base, label: "Live view" },
    { href: `${base}/map`, label: "App map" },
    { href: `${base}/bugs`, label: "Bugs", count: bugs.data?.length },
    { href: `${base}/ship`, label: "Ship check" },
  ];
  const m = mission.data;

  return (
    <div className="-mx-4 -mt-3 mb-3 flex items-center gap-5 border-b border-line">
      <Link href="/app/tests" className="flex items-center text-dim hover:text-ink" aria-label="All tests"><ChevronLeft className="size-4" /></Link>
      <div className="min-w-0 py-2">
        <div className="truncate font-display text-[20px] font-extrabold uppercase leading-none">
          {m ? m.target_url.replace(/^https?:\/\//, "").replace(/\/$/, "") : "…"}
        </div>
        <div className="code mt-1 flex items-center gap-2 text-[9.5px]">{real ? runCode(real) : "Latest test"} {m && <RunState status={m.status} />}</div>
      </div>
      <nav className="ml-auto flex h-full items-stretch self-stretch">
        {tabs.map((t) => {
          const on = path === t.href;
          return (
            <Link key={t.href} href={t.href}
              className={`relative flex items-center gap-2 px-4 text-[13.5px] transition-colors ${on ? "font-semibold text-ink" : "text-dim hover:text-ink"}`}>
              {t.label}
              {t.count != null && <span className={`px-1.5 font-mono text-[10.5px] ${on ? "bg-hz text-black" : "bg-raise text-dim"}`}>{t.count}</span>}
              {on && <span className="absolute inset-x-3 -bottom-px h-[3px] bg-hz" />}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
