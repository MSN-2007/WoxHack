"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Ban, Radio, RadioTower, RefreshCw, RotateCcw } from "lucide-react";
import { api, bugState, elapsed, frameUrl, FINISHED, type AppMap, type Bug, type LiveEvent, type Mission } from "@/lib/api";
import { useLiveEvents } from "@/lib/live";
import { useMissionId } from "@/lib/useMissionId";
import AppMapView from "@/components/AppMapView";
import BugCard from "@/components/BugCard";
import { CrashMark, SectionLabel } from "@/components/brand";
import { Empty, ErrorBox, HealthReading, Loading, PERSONAS, RunState } from "@/components/ui";

type Line = { key: number; persona: string; text: string; kind: string; at?: string };
const STATES = ["queued", "mapping", "attacking", "verifying", "reporting", "completed"];
const STAGE_LABEL: Record<string, string> = {
  queued: "WAITING", mapping: "EXPLORING", attacking: "TESTING", verifying: "DOUBLE-CHECKING", reporting: "WRITING REPORT", completed: "DONE",
};
const TIMELINE_MAX = 400;

function useDebounced(fn: () => void, ms: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latest = useRef(fn);
  useEffect(() => { latest.current = fn; });
  useEffect(() => () => clearTimeout(timer.current), []);
  return useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => latest.current(), ms);
  }, [ms]);
}

export default function MissionControl() {
  const { id, none, error: idError } = useMissionId();
  const [mission, setMission] = useState<Mission | null>(null);
  const [map, setMap] = useState<AppMap>({ nodes: [], edges: [] });
  const [bugs, setBugs] = useState<Bug[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [caption, setCaption] = useState<{ text: string; persona: string } | null>(null);
  const [frame, setFrame] = useState(0);
  const [flash, setFlash] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const counter = useRef(0);

  const loadMission = useCallback(async () => {
    if (!id) return;
    try { setMission(await api.mission(id)); setError(null); } catch (e) { setError((e as Error).message); }
  }, [id]);
  const loadMap = useDebounced(() => id && api.map(id).then(setMap).catch(() => {}), 500);
  const loadBugs = useDebounced(() => id && api.bugs({ mission_id: id }).then(setBugs).catch(() => {}), 400);
  const refreshMission = useDebounced(loadMission, 300);

  useEffect(() => {
    if (!id) return;
    api.mission(id).then(setMission, (e) => setError((e as Error).message));
    api.map(id).then(setMap).catch(() => {});
    api.bugs({ mission_id: id }).then(setBugs).catch(() => {});
  }, [id]);

  // the timer keeps moving while the mission runs
  useEffect(() => {
    if (!mission || FINISHED.has(mission.status)) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [mission]);

  const push = (persona: string, text: string, kind: string, at?: string) => {
    counter.current += 1;
    const line = { key: counter.current, persona, text, kind, at };
    setLines((l) => [line, ...l].slice(0, TIMELINE_MAX));
  };

  const connected = useLiveEvents(id, (e: LiveEvent) => {
    const p = e.payload as Record<string, unknown>;
    switch (e.type) {
      case "frame": setFrame(Number(p.seq) || 0); break;
      case "step":
        setCaption({ text: String(p.narration), persona: String(p.persona ?? "scout") });
        // red is kept for proven bugs; a first sighting is only a suspect
        push(String(p.persona ?? "scout"), String(p.narration), p.kind === "bug" ? "suspect" : String(p.kind ?? "info"), e.at);
        break;
      case "attack.start":
        setCaption({ text: String(p.narration), persona: String(p.persona) });
        push(String(p.persona), String(p.narration), "attack", e.at);
        break;
      case "suspect": push(String(p.persona), `Suspect: ${p.rule} at ${p.location}`, "suspect", e.at); loadMap(); break;
      case "verify":
        push("verifier", `Replaying in a fresh browser (${p.attempt}/2): ${p.result === "broke" ? "it broke again" : p.result === "held" ? "it held" : "replay error"}`,
          p.result === "broke" ? "suspect" : "info", e.at);
        break;
      case "bug.confirmed": {
        const bug = p.bug as Bug;
        push(bug.persona, `Bug proven: ${bug.title} (broke ${bug.reproduced})`, "bug", e.at);
        setFlash((n) => n + 1);
        loadBugs(); loadMap();
        break;
      }
      case "bug.suspected": push("verifier", `Needs a look: broke only once of twice at ${p.location}`, "suspect", e.at); break;
      case "bug.discarded": push("verifier", `Ruled out: didn\u2019t break again at ${p.location}`, "info", e.at); loadMap(); break;
      case "retest.start": push("verifier", `Re-testing ${p.bug_id}: ${p.title}`, "attack", e.at); break;
      case "retest": push("verifier", `Re-test ${p.bug_id} replay ${p.attempt}/2: ${p.result === "broke" ? "still breaks" : "held"}`, p.result === "broke" ? "bug" : "fixed", e.at); break;
      case "retest.result":
        push("verifier", `${p.bug_id}: ${String(p.status).replace("_", " ")} (${p.reproduced})`, p.status === "fixed" ? "fixed" : p.status === "still_broken" ? "bug" : "suspect", e.at);
        loadBugs(); loadMap();
        break;
      case "retest.completed": break;
      case "retest.saved": loadBugs(); loadMap(); refreshMission(); break;
      case "retest.failed": push("verifier", `Re-test failed: ${p.error}`, "suspect", e.at); refreshMission(); break;
      case "health": setMission((m) => (m ? { ...m, health: { ...(m.health ?? { open: {}, formula: "" }), score: Number(p.score) } as Mission["health"] } : m)); break;
      case "scout.node": case "scout.edge": case "scout.node.status": loadMap(); break;
      case "mission.state": push("scout", `Mission ${p.state}`, "state", e.at); refreshMission(); break;
      case "mission.done": refreshMission(); loadBugs(); loadMap(); break;
    }
  });

  async function act(fn: () => Promise<unknown>) {
    setBusy(true);
    try { await fn(); await loadMission(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }

  if (idError) return <ErrorBox message={idError} />;
  if (none) return <Empty title="No tests yet"><Link className="text-hz" href="/app/missions/new">Test your app →</Link></Empty>;
  if (!mission) return error ? <ErrorBox message={error} /> : <Loading label="Opening test" />;

  const finished = FINISHED.has(mission.status);
  const running = !finished || !!mission.busy;
  const persona = running ? PERSONAS[caption?.persona ?? "scout"] ?? PERSONAS.scout : PERSONAS.verifier;
  const open = bugs.filter((b) => bugState(b) === "broken").length;
  const fixedCount = bugs.filter((b) => bugState(b) === "fixed").length;
  const stage = mission.status === "completed" ? STATES.length : STATES.indexOf(mission.status === "extra checks" ? "reporting" : mission.status === "signing in" ? "mapping" : mission.status);

  return (
    <div className="-mx-4 -mb-3 flex h-[calc(100vh-6rem)] flex-col gap-3">
      {/* run header */}
      <header className="panel relative overflow-hidden">
        <div className={`h-1.5 ${running ? "hazard-live" : mission.status === "completed" ? "bg-fixed" : "bg-line2"}`} />
        <div className="flex flex-wrap items-center gap-x-8 gap-y-3 px-5 py-3">
          <div className="min-w-[27rem] flex-1">
            <div className="flex gap-1">
              {STATES.map((s, i) => (
                <div key={s} className="flex-1">
                  <div className={`h-1.5 ${i < stage ? "bg-hz" : i === stage ? "animate-blink bg-hz" : "bg-line2"}`} />
                  <div className={`mt-1 font-mono text-[9px] tracking-widest ${i === stage ? "text-hz" : i < stage ? "text-ink/70" : "text-faint"}`}>{STAGE_LABEL[s] ?? s}</div>
                </div>
              ))}
            </div>
            {["cancelled", "failed"].includes(mission.status) && <div className="mt-1"><RunState status={mission.status} /></div>}
          </div>
          <div className="flex items-end gap-7">
            <div><div className="code">Score</div><HealthReading score={mission.health?.score ?? 100} size={40} /></div>
            <div><div className="code">Bugs</div><div className="reading text-[40px] text-bug">{String(open).padStart(2, "0")}</div></div>
            {fixedCount > 0 && <div><div className="code">Fixed</div><div className="reading text-[40px] text-fixed">{String(fixedCount).padStart(2, "0")}</div></div>}
            <div><div className="code">Time</div><div className="reading text-[40px]">{elapsed(mission.started_at, mission.finished_at)}</div></div>
            <span title={connected ? "Connected live" : "Reconnecting"} className={`mb-2 font-mono text-[10px] tracking-widest ${connected ? "text-fixed" : "text-sus"}`}>
              {connected ? <Radio className="size-4" /> : <RadioTower className="size-4" />}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {!finished && <button className="btn" disabled={busy} onClick={() => act(() => api.cancel(mission.id))}><Ban className="size-3.5" /> Stop</button>}
            {finished && bugs.length > 0 && (
              <button className="btn btn-hz" disabled={busy || !!mission.busy} onClick={() => act(() => api.retestAll(mission.id))}>
                <RefreshCw className={`size-3.5 ${mission.busy ? "animate-spin" : ""}`} /> {mission.busy === "retest" ? "Checking fixes" : "Check my fixes"}
              </button>
            )}
            {finished && mission.is_demo ? (
              <button className="btn" disabled={busy} onClick={() => act(api.demoReset)} title="Demo only: turns every hidden bug in the demo shop back on">
                <RotateCcw className="size-3.5" /> Reset demo
              </button>
            ) : null}
          </div>
        </div>
      </header>
      {error && <ErrorBox message={error} />}

      <div className="grid min-h-0 flex-1 grid-cols-12 gap-3">
        {/* DNA */}
        <section className="panel col-span-3 flex min-h-0 flex-col">
          <SectionLabel n="01" right={`${map.nodes.length} parts`}>App map</SectionLabel>
          <div className="min-h-0 flex-1">{map.nodes.length ? <AppMapView map={map} compact /> : <Loading label="Mapping" />}</div>
          <div className="flex gap-3 border-t border-line px-3 py-2 font-mono text-[9.5px] tracking-widest text-dim">
            <span><span className="text-ink">■</span> FINE</span><span className="text-sus">■ LOOKING</span>
            <span className="text-bug">■ BUG</span><span className="text-fixed">■ FIXED</span>
          </div>
        </section>

        {/* camera */}
        <section className="col-span-6 flex min-h-0 flex-col gap-3">
          <div key={flash} className={`viewfinder panel relative flex-1 overflow-hidden bg-black ${flash ? "animate-impact" : ""}`}>
            <div className="absolute left-4 top-3 z-10 flex items-center gap-3 font-mono text-[10px] tracking-widest">
              <span className={`flex items-center gap-1.5 ${running ? "text-hz" : "text-dim"}`}><span className={`size-2 ${running ? "animate-blink bg-hz" : "bg-dim"}`} />{running ? "LIVE" : "PAUSED"}</span>
              <span className="text-dim">WHAT THE AI SEES</span>
            </div>
            <div className="absolute right-4 top-3 z-10 font-mono text-[10px] tracking-widest text-dim">FRAME {String(frame).padStart(4, "0")}</div>
            {frame ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={frameUrl(mission.id, frame)} alt="What the agent's browser shows right now" className="absolute inset-0 h-full w-full object-contain p-8" />
            ) : (
              <div className="grid h-full place-items-center">
                <div className="text-center">
                  <CrashMark size={44} tone="dim" className="mx-auto" />
                  <div className="code mt-3">{running ? "Opening your app…" : "The AI\u2019s screen shows here while a test is running"}</div>
                </div>
              </div>
            )}
            {running && <div className="pointer-events-none absolute inset-0 overflow-hidden"><div className="h-1/3 w-full animate-scan bg-gradient-to-b from-transparent via-hz/[0.04] to-transparent" /></div>}
          </div>
          <div className="panel flex items-stretch">
            <span className="grid shrink-0 place-items-center px-3 font-mono text-[11px] font-semibold text-black" style={{ background: persona.colour }}>{persona.code}</span>
            <div className="min-w-0 flex-1 px-4 py-3">
              <div className="code" style={{ color: persona.colour }}>{persona.name}</div>
              <div className="mt-0.5 truncate font-mono text-[15px] text-ink">{running ? (caption?.text ?? "Starting…") : `Test ${mission.status === "completed" ? "done" : mission.status}. ${open} bug${open === 1 ? "" : "s"} to fix, ${fixedCount} fixed.`}<span className={running ? "animate-blink text-hz" : "hidden"}>_</span></div>
            </div>
          </div>
        </section>

        {/* impacts */}
        <section className="panel col-span-3 flex min-h-0 flex-col">
          <SectionLabel n="02" right={`${bugs.length} proven`}>Bugs found</SectionLabel>
          <div className="flex-1 space-y-2 overflow-y-auto p-2">
            {bugs.length === 0
              ? <p className="p-3 text-dim">{running ? "Nothing proven yet. A problem only counts as a bug once it breaks twice in a fresh browser." : "No bugs found."}</p>
              : bugs.map((b) => <BugCard key={b.uid} bug={b} compact />)}
          </div>
        </section>
      </div>

      {/* telemetry */}
      <div className="grid h-56 shrink-0 grid-cols-12 gap-3">
        <section className={`panel ${finished ? "col-span-7" : "col-span-12"} flex min-h-0 flex-col`}>
          <SectionLabel n="03" right={`${lines.length} steps`}>What the AI is doing</SectionLabel>
          <ol className="flex-1 overflow-y-auto px-4 py-1.5 font-mono text-[11.5px]">
            {lines.map((l) => {
              const p = PERSONAS[l.persona];
              const tone = { bug: "font-semibold text-bug", fixed: "text-fixed", suspect: "text-sus", attack: "text-ink", state: "text-hz", action: "text-dim" }[l.kind] ?? "text-ink/75";
              return (
                <li key={l.key} className="flex gap-3 py-[2px]">
                  <span className="w-[60px] shrink-0 text-faint">{l.at ? new Date(l.at).toLocaleTimeString([], { hour12: false }) : ""}</span>
                  <span className="w-10 shrink-0 font-semibold" style={{ color: p?.colour ?? "#8f8b7c" }}>{p?.code ?? "--"}</span>
                  <span className={tone}>{l.kind === "bug" ? "▲ " : l.kind === "suspect" ? "△ " : l.kind === "fixed" ? "✓ " : ""}{l.text}</span>
                </li>
              );
            })}
          </ol>
        </section>
        {finished && (
          <section className="panel col-span-5 flex min-h-0 flex-col">
            <SectionLabel n="04" right={`took ${elapsed(mission.started_at, mission.finished_at)}`}>Summary</SectionLabel>
            <div className="grid grid-cols-4 border-b border-line">
              {([["Bugs", mission.counts?.confirmed ?? 0, "text-bug"], ["Need a look", mission.counts?.suspected ?? 0, "text-sus"],
                ["Ruled out", mission.counts?.discarded ?? 0, "text-dim"], ["Not tested", mission.untested?.length ?? 0, "text-dim"]] as const).map(([l, v, c]) => (
                <div key={l} className="border-r border-line px-4 py-3 last:border-r-0">
                  <div className="code">{l}</div>
                  <div className={`reading mt-1 text-4xl ${c}`}>{String(v).padStart(2, "0")}</div>
                </div>
              ))}
            </div>
            <div className="flex-1 overflow-y-auto px-4 py-3 font-mono text-[11px] text-dim">
              {mission.stats && <div>{mission.stats.pages} pages visited · {mission.stats.ui_attacks} things tried on screen · {mission.stats.api_requests} hidden requests sent</div>}
              {mission.error && <div className="text-sus">{mission.error}</div>}
              {(mission.untested ?? []).slice(0, 12).map((u, i) => <div key={i} className="truncate">— not tested: {u.what} ({u.reason})</div>)}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
