"use client";

import Link from "next/link";
import { ArrowRight, Crosshair } from "lucide-react";
import { api, bugState, elapsed } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { CrashMark, SectionLabel } from "@/components/brand";
import {
  Dummy, Empty, ErrorBox, HealthBar, HealthReading, Loading, Masthead, Readout, RunState, runCode, SeverityBadge,
} from "@/components/ui";
import { Untested } from "@/components/Untested";

export default function ControlRoom() {
  const missions = useLoad(api.missions, [], 4000);
  const latest = missions.data?.[0];
  const bugs = useLoad(() => (latest ? api.bugs({ mission_id: latest.id }) : Promise.resolve([])), [latest?.id], 4000);
  const board = useLoad(api.scoreboard, [], 10000);

  if (missions.error) return <><Masthead code="Crash test lab" title="Home" /><ErrorBox message={missions.error} /></>;
  if (missions.loading) return <Loading />;

  const list = bugs.data ?? [];
  const open = list.filter((b) => bugState(b) === "broken");
  const fixed = list.filter((b) => bugState(b) === "fixed");
  const severe = open.filter((b) => b.severity === "critical" || b.severity === "high");
  const crit = open.filter((b) => b.severity === "critical").length;

  return (
    <>
      <Masthead code="Crash test lab" title="Home"
        sub={latest ? <>Your latest test, on <span className="font-mono text-ink">{latest.target_url}</span> ({runCode(latest.id).replace("Test · ", "")})</> : "No tests yet."}>
        <Link href="/app/missions/new" className="btn btn-hz px-5 py-3"><Crosshair className="size-4" /> Test my app</Link>
      </Masthead>

      {!latest ? (
        <Empty title="No tests yet">Paste your app&apos;s link (or use the demo shop) and press Break it.</Empty>
      ) : (
        <>
          {/* the main reading */}
          <section className="panel grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]">
            <div className="relative border-b border-line p-6 lg:border-b-0 lg:border-r">
              <div className="code">App score</div>
              <div className="mt-3"><HealthReading score={latest.health?.score} size={112} /></div>
              <div className="mt-4"><HealthBar score={latest.health?.score} /></div>
              <div className={`mt-4 font-display text-2xl font-bold uppercase leading-tight ${crit ? "text-bug" : open.length ? "text-hz" : "text-fixed"}`}>
                {crit ? `${crit} critical bug${crit > 1 ? "s" : ""} open. Not safe to release.` : open.length ? `${open.length} bug${open.length > 1 ? "s" : ""} to fix before release.` : "No open bugs. Good to go."}
              </div>
              <Link href={`/app/missions/${latest.id}`} className="code mt-4 inline-flex items-center gap-1 text-hz hover:underline">Open this test <ArrowRight className="size-3" /></Link>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4">
              <Readout label="Bugs to fix" value={String(open.length).padStart(2, "0")} tone={open.length ? "bug" : undefined} sub="each broke twice" />
              <Readout label="Fixed" value={String(fixed.length).padStart(2, "0")} tone={fixed.length ? "fixed" : undefined} sub="checked again, held" />
              <Readout label="Need a look" value={String(latest.counts?.suspected ?? 0).padStart(2, "0")} tone={latest.counts?.suspected ? "sus" : undefined} sub="broke only once" />
              <Readout label="Pages found" value={String(latest.stats?.pages ?? "--").padStart(2, "0")} sub={`+ ${latest.stats?.endpoints ?? 0} hidden requests`} />
              <div className="col-span-2 border-t border-line md:col-span-4">
                {board.data?.available ? (
                  <div className="flex flex-wrap items-center gap-x-8 gap-y-3 p-5">
                    <div className="hazard h-12 w-3 shrink-0" />
                    <div>
                      <div className="code">Demo shop record</div>
                      <div className="reading mt-1 text-5xl">{board.data.found}<span className="text-dim">/{board.data.planted}</span></div>
                    </div>
                    <div className="text-dim">hidden bugs caught by the AI,<br />with no hints given</div>
                    <div className="ml-auto flex gap-8">
                      <div><div className="code">False alarms</div><div className="reading mt-1 text-4xl">{board.data.false_alarms}</div></div>
                      <div><div className="code">Broke twice</div><div className="reading mt-1 text-4xl text-hz">{board.data.reproduced_twice}</div></div>
                    </div>
                  </div>
                ) : <div className="p-5 text-dim">Run a full scan of the demo shop to set the lab record.</div>}
              </div>
            </div>
          </section>

          <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <section className="panel">
              <SectionLabel n="01" right={`${severe.length} open`}>Most serious bugs</SectionLabel>
              {severe.length === 0 ? <p className="p-4 text-dim">Nothing severe open.</p> : (
                <ul>
                  {severe.map((b) => (
                    <li key={b.uid} className="border-b border-line last:border-0">
                      <Link href={`/app/bugs/${b.uid}`} className="group flex items-center gap-3 px-4 py-3 hover:bg-raise">
                        <CrashMark size={14} tone="bug" />
                        <span className="w-12 font-mono text-[10.5px] text-dim">BUG {b.bug_no.replace("BUG-", "")}</span>
                        <SeverityBadge severity={b.severity} />
                        <span className="flex-1 truncate group-hover:text-hz">{b.title}</span>
                        <Dummy persona={b.persona} showName={false} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <Untested items={latest.untested} n="02" />
          </div>

          <section className="panel mt-5">
            <SectionLabel n="03" right={<Link href="/app/tests" className="hover:text-hz">All {missions.data!.length} tests →</Link>}>Recent tests</SectionLabel>
            <table className="w-full">
              <thead>
                <tr className="code border-b border-line text-left text-[9.5px]">
                  <th className="px-4 py-2 font-normal">When</th><th className="font-normal">App</th><th className="font-normal">What</th>
                  <th className="font-normal">Status</th><th className="font-normal">Bugs</th><th className="font-normal">Score</th><th className="pr-4 text-right font-normal">Took</th>
                </tr>
              </thead>
              <tbody>
                {missions.data!.slice(0, 8).map((m) => (
                  <tr key={m.id} className="border-b border-line last:border-0 hover:bg-raise">
                    <td className="px-4 py-2.5"><Link className="font-mono text-[12px] text-hz hover:underline" href={`/app/missions/${m.id}`}>{runCode(m.id).replace("Test · ", "")}</Link></td>
                    <td className="max-w-56 truncate font-mono text-[12px] text-dim">{m.target_url}</td>
                    <td className="text-[12.5px] text-dim">{({ full: "Everything", checkout: "Checkout", cart: "Cart", signup: "Sign-up" } as Record<string, string>)[m.mission_type] ?? m.mission_type}</td>
                    <td><RunState status={m.status} /></td>
                    <td className="reading text-xl text-bug">{m.counts?.confirmed ?? "--"}</td>
                    <td><HealthReading score={m.health?.score} size={22} /></td>
                    <td className="pr-4 text-right font-mono text-[12px] text-dim">{elapsed(m.started_at, m.finished_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </>
      )}
    </>
  );
}
