"use client";

import { api, bugState, FINISHED, type Bug, type Mission } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { SectionLabel } from "./brand";
import { Empty, ErrorBox, HealthBar, HealthReading, Loading, runCode } from "./ui";
import { Untested } from "./Untested";
import Promises from "@/components/Promises";
import Labs from "@/components/Labs";

const SEVERITIES = ["critical", "high", "medium", "low"] as const;
const WEIGHT = { critical: 25, high: 10, medium: 5, low: 2 };

function verdict(open: Bug[], mission: Mission) {
  const crit = open.filter((b) => b.severity === "critical").length;
  const high = open.filter((b) => b.severity === "high").length;
  const s = (n: number) => (n > 1 ? "s" : "");
  if (crit) return { stamp: "Not ready", text: `${crit} critical bug${s(crit)} still open. Don't release yet.`, tone: "bug" };
  if (high) return { stamp: "Fix first", text: `${high} serious bug${s(high)} still open. Fix before releasing.`, tone: "bug" };
  if (open.length) return { stamp: "Almost", text: `${open.length} small bug${s(open.length)} left. OK to release, fix soon.`, tone: "sus" };
  const untested = mission.untested?.length ?? 0;
  return { stamp: "Ready", text: `No open bugs.${untested ? ` ${untested} thing${s(untested)} weren't tested (see below).` : ""}`, tone: "fixed" };
}

/** Is this test's app safe to release? */
export default function ShipCheck({ missionId }: { missionId: string }) {
  const mission = useLoad(() => api.mission(missionId), [missionId], 5000);
  const bugs = useLoad(() => api.bugs({ mission_id: missionId }), [missionId], 5000);
  const missions = useLoad(api.missions, []);

  if (mission.error || bugs.error) return <ErrorBox message={(mission.error ?? bugs.error)!} />;
  if (!mission.data || !bugs.data) return <Loading />;
  const m = mission.data;
  if (!FINISHED.has(m.status)) return <Empty title="Still testing">The answer appears here when the test finishes.</Empty>;

  const open = bugs.data.filter((b) => bugState(b) === "broken");
  const fixed = bugs.data.filter((b) => bugState(b) === "fixed");
  const v = verdict(open, m);
  const health = m.health;
  const c = { bug: "#ff2e2e", sus: "#ff8a00", fixed: "#3ddc84" }[v.tone]!;
  const previous = missions.data?.find((x) => x.status === "completed" && x.target_url === m.target_url && x.id < m.id);

  return (
    <div className="max-w-5xl">
      <section className="panel">
        <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <div className="border-b border-line p-7 md:border-b-0 md:border-r">
            <div className="code">App score</div>
            <div className="mt-3"><HealthReading score={health?.score} size={120} /></div>
            <div className="mt-4"><HealthBar score={health?.score} /></div>
            {previous && <div className="code mt-4">Earlier test ({runCode(previous.id).replace("Test · ", "")}): <span className="text-ink">{previous.health?.score ?? "--"}</span></div>}
          </div>
          <div className="flex flex-col justify-center p-7">
            <div className="code">Safe to release?</div>
            <div className="mt-3 inline-block -rotate-2 self-start border-4 px-5 py-1 font-display text-6xl font-extrabold uppercase leading-none tracking-tight" style={{ color: c, borderColor: c }}>{v.stamp}</div>
            <div className="mt-5 text-[19px] font-medium leading-snug">{v.text}</div>
            <div className="mt-4 border-t border-line pt-3 text-[12.5px] text-dim">
              Start at 100. Each open bug takes points off: critical −25, high −10, medium −5, low −2. Fixed bugs don&apos;t count.
            </div>
          </div>
        </div>
      </section>

      <section className="panel mt-4">
        <SectionLabel n="01">Open bugs by how serious they are</SectionLabel>
        <div className="grid grid-cols-2 md:grid-cols-4">
          {SEVERITIES.map((s) => {
            const n = health?.open?.[s] ?? 0;
            return (
              <div key={s} className="border-r border-line px-5 py-4 last:border-r-0">
                <div className="code">{s} · −{WEIGHT[s]} each</div>
                <div className={`reading mt-2 text-5xl ${n ? (s === "critical" || s === "high" ? "text-bug" : "text-sus") : "text-faint"}`}>{String(n).padStart(2, "0")}</div>
              </div>
            );
          })}
        </div>
        <div className="grid grid-cols-3 border-t border-line">
          {([["Fixed", fixed.length, fixed.length ? "text-fixed" : "text-faint"],
            ["Need a look (not counted)", m.counts?.suspected ?? 0, m.counts?.suspected ? "text-sus" : "text-faint"],
            ["Not tested", m.untested?.length ?? 0, "text-ink"]] as const).map(([l, n, cls]) => (
            <div key={l} className="border-r border-line px-5 py-4 last:border-r-0">
              <div className="code">{l}</div><div className={`reading mt-2 text-4xl ${cls}`}>{String(n).padStart(2, "0")}</div>
            </div>
          ))}
        </div>
      </section>
      <div className="mt-4"><Untested items={m.untested} n="02" /></div>
      <div className="mt-4"><Promises missionId={m.id} n="03" /></div>
      <div className="mt-4"><Labs missionId={m.id} n="04" /></div>
    </div>
  );
}
