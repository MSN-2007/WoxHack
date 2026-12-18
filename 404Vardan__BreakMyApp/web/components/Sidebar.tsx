"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bug, Crosshair, History, House, Search, Settings } from "lucide-react";
import { api, FINISHED } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { Logo } from "./brand";
import { healthColour, runCode } from "./ui";
import { openSearch } from "./SearchPalette";

const NAV = [
  { href: "/app", label: "Home", icon: House, match: (p: string) => p === "/app" },
  { href: "/app/tests", label: "Tests", icon: History, match: (p: string) => p === "/app/tests" || (p.startsWith("/app/missions/") && p !== "/app/missions/new") },
  { href: "/app/bugs", label: "Bugs", icon: Bug, match: (p: string) => p.startsWith("/app/bugs") },
  { href: "/app/settings", label: "Settings", icon: Settings, match: (p: string) => p.startsWith("/app/settings") },
];

export default function Sidebar() {
  const path = usePathname();
  const missions = useLoad(api.missions, [], 5000);
  const latest = missions.data?.[0];
  const live = latest && !FINISHED.has(latest.status);

  return (
    <aside className="sticky top-0 flex h-screen w-[228px] shrink-0 flex-col border-r border-line bg-bg">
      <div className="hazard h-1.5" />
      <div className="px-5 pb-6 pt-5"><Logo href="/app" /></div>

      <div className="space-y-2 px-4">
        <Link href="/app/missions/new"
          className={`btn btn-hz w-full justify-center py-3 text-[12px] ${path === "/app/missions/new" ? "ring-2 ring-hz/40 ring-offset-2 ring-offset-bg" : ""}`}>
          <Crosshair className="size-4" /> Test my app
        </Link>
        <button onClick={openSearch}
          className="flex w-full items-center gap-2 border border-line bg-panel px-3 py-2 text-left text-[13px] text-dim transition-colors hover:border-line2 hover:text-ink">
          <Search className="size-3.5" /> Search
          <kbd className="ml-auto border border-line2 px-1.5 font-mono text-[10px] text-faint">Ctrl K</kbd>
        </button>
      </div>

      <nav className="mt-6 flex-1 space-y-0.5 px-3">
        {NAV.map(({ href, label, icon: Icon, match }) => {
          const on = match(path);
          return (
            <Link key={href} href={href}
              className={`relative flex items-center gap-3 px-3 py-2.5 text-[14px] transition-colors ${on ? "bg-raise font-semibold text-ink" : "text-dim hover:bg-panel hover:text-ink"}`}>
              {on && <span className="absolute inset-y-1.5 left-0 w-[3px] bg-hz" />}
              <Icon className={`size-4 ${on ? "text-hz" : ""}`} strokeWidth={on ? 2.25 : 1.75} />
              {label}
            </Link>
          );
        })}
      </nav>

      {latest && (
        <Link href={`/app/missions/${latest.id}`} className="group m-3 block border border-line bg-panel p-3 transition-colors hover:border-line2">
          <div className="flex items-center justify-between">
            <span className="code text-[9.5px]">{live ? "Testing now" : "Latest test"}</span>
            {live && <span className="size-1.5 animate-blink bg-hz" />}
          </div>
          <div className="mt-1.5 truncate font-mono text-[11.5px] text-ink/85">{latest.target_url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</div>
          <div className="mt-2 flex items-end justify-between">
            <span className="code text-[9.5px] text-faint">{runCode(latest.id).replace("Test · ", "")}</span>
            <span className="reading text-[26px]" style={{ color: healthColour(latest.health?.score) }}>
              {latest.health?.score ?? "--"}<span className="ml-0.5 font-mono text-[9px] font-normal text-dim">/100</span>
            </span>
          </div>
        </Link>
      )}
    </aside>
  );
}
