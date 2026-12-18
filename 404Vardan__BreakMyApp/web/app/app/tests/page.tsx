"use client";

import Link from "next/link";
import { Crosshair } from "lucide-react";
import { api, elapsed } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { Empty, ErrorBox, HealthReading, Loading, Masthead, RunState, runCode } from "@/components/ui";

const KIND: Record<string, string> = { full: "Everything", checkout: "Checkout", cart: "Cart", signup: "Sign-up" };

export default function TestsPage() {
  const missions = useLoad(api.missions, [], 4000);
  if (missions.error) return <ErrorBox message={missions.error} />;
  if (missions.loading) return <Loading />;
  const list = missions.data ?? [];

  return (
    <>
      <Masthead code="Tests" title="Tests" sub="Every test you've run, newest first. Open one to watch it, see its map, its bugs and whether it's safe to release.">
        <Link href="/app/missions/new" className="btn btn-hz px-5 py-3"><Crosshair className="size-4" /> Test my app</Link>
      </Masthead>
      {list.length === 0 ? <Empty title="No tests yet">Paste your app&apos;s link and press Break it.</Empty> : (
        <div className="panel">
          {list.map((m) => (
            <Link key={m.id} href={`/app/missions/${m.id}`}
              className="group grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-8 border-b border-line px-5 py-4 last:border-0 hover:bg-raise">
              <div className="min-w-0">
                <div className="truncate font-display text-2xl font-extrabold uppercase leading-none group-hover:text-hz">{m.target_url.replace(/^https?:\/\//, "").replace(/\/$/, "")}</div>
                <div className="code mt-1.5 flex items-center gap-3">{runCode(m.id).replace("Test · ", "")} · {KIND[m.mission_type] ?? m.mission_type} · took {elapsed(m.started_at, m.finished_at)} <RunState status={m.status} /></div>
              </div>
              <div className="text-right"><div className="code">Bugs</div><div className="reading mt-1 text-3xl text-bug">{m.counts?.confirmed ?? "--"}</div></div>
              <div className="text-right"><div className="code">Pages</div><div className="reading mt-1 text-3xl">{m.stats?.pages ?? "--"}</div></div>
              <div className="w-28 text-right"><div className="code">Score</div><div className="mt-1"><HealthReading score={m.health?.score} size={30} /></div></div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
