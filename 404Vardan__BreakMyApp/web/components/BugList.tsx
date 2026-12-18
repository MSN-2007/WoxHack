"use client";

import { useMemo, useState } from "react";
import { api, bugState } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import BugCard from "./BugCard";
import { Empty, ErrorBox, Loading, PERSONAS, runCode } from "./ui";

const ORDER = { critical: 0, high: 1, medium: 2, low: 3 };

/** Bugs of one test. Without `missionId` it starts on the newest test and lets you pick another. */
export default function BugList({ missionId: fixed }: { missionId?: string }) {
  const missions = useLoad(() => (fixed ? Promise.resolve([]) : api.missions()), [fixed]);
  const [picked, setPicked] = useState("");
  const missionId = fixed ?? (picked || missions.data?.[0]?.id || "");
  const bugs = useLoad(() => (missionId ? api.bugs({ mission_id: missionId }) : Promise.resolve([])), [missionId], 5000);
  const [state, setState] = useState("all");
  const [severity, setSeverity] = useState("all");
  const [persona, setPersona] = useState("all");

  const list = useMemo(() => (bugs.data ?? [])
    .filter((b) => state === "all" || bugState(b) === state)
    .filter((b) => severity === "all" || b.severity === severity)
    .filter((b) => persona === "all" || b.persona === persona)
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity]), [bugs.data, state, severity, persona]);

  const select = (label: string, value: string, set: (v: string) => void, options: [string, string][]) => (
    <select aria-label={label} className="field w-auto cursor-pointer py-2 text-[12.5px]" value={value} onChange={(e) => set(e.target.value)}>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  if (missions.error) return <ErrorBox message={missions.error} />;
  if (!fixed && missions.loading) return <Loading />;

  const all = bugs.data ?? [];
  const open = all.filter((b) => bugState(b) === "broken").length;
  const done = all.filter((b) => bugState(b) === "fixed").length;

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        {!fixed && (missions.data?.length ?? 0) > 0 &&
          select("Test", missionId, setPicked, (missions.data ?? []).map((m) => [m.id, `${runCode(m.id)} · ${m.counts?.confirmed ?? 0} bugs`]))}
        {select("Status", state, setState, [["all", `All (${all.length})`], ["broken", `To fix (${open})`], ["fixed", `Fixed (${done})`], ["inconclusive", "Unclear"]])}
        {select("How serious", severity, setSeverity, [["all", "Any seriousness"], ["critical", "Critical"], ["high", "High"], ["medium", "Medium"], ["low", "Low"]])}
        {select("Found by", persona, setPersona, [["all", "Found by anyone"], ...Object.entries(PERSONAS).filter(([k]) => k !== "verifier").map(([k, p]) => [k, p.name] as [string, string])])}
      </div>
      {bugs.error ? <ErrorBox message={bugs.error} />
        : !missionId ? <Empty title="No bugs yet">Test your app first.</Empty>
        : bugs.loading ? <Loading />
        : list.length === 0 ? <Empty title={all.length ? "Nothing matches these filters" : "No bugs found in this test"} />
        : <div className="grid gap-2 lg:grid-cols-2">{list.map((b) => <BugCard key={b.uid} bug={b} />)}</div>}
    </>
  );
}
