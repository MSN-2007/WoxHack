"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, ClipboardCopy, Download, RefreshCw, Sparkles, Wrench } from "lucide-react";
import { api, artifact, bugState, type Bug } from "@/lib/api";
import { useLiveEvents } from "@/lib/live";
import { useLoad } from "@/lib/useLoad";
import { RULES } from "@/lib/rules";
import { byPlace, moduleHref } from "@/content/modules";
import { CrashMark, SectionLabel } from "@/components/brand";
import { BugExtraButtons, BugExtraPanel } from "@/components/BugExtras";
import { Dummy, ErrorBox, Loading, Proof, runCode, SeverityBadge, Verdict } from "@/components/ui";

export default function BugDetail() {
  const { id } = useParams<{ id: string }>();
  const uid = decodeURIComponent(id);
  const bug = useLoad(() => api.bug(uid), [uid]);
  const mission = useLoad(() => (bug.data ? api.mission(bug.data.mission_id) : Promise.resolve(null)), [bug.data?.mission_id]);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [since, setSince] = useState(0);
  const [extra, setExtra] = useState<"prompt" | "vaccine" | "reel" | null>(null);

  // follow this bug's re-test live
  useLiveEvents(running && bug.data ? bug.data.mission_id : null, (e) => {
    if (e.at && Date.parse(e.at) < since) return;
    // retest.saved comes after the database write, so reloading then shows the new verdict
    if (e.type === "retest.saved" || e.type === "retest.failed") { setRunning(false); setNote(null); bug.reload(); return; }
    if (e.payload.bug_id !== bug.data?.bug_no) return;
    if (e.type === "retest") setNote(`Replay ${e.payload.attempt}/2 in a fresh browser: ${e.payload.result === "broke" ? "it still breaks" : "it held"}`);
    if (e.type === "retest.result") setNote(`Re-test ${String(e.payload.status).replace("_", " ")} (${e.payload.reproduced}). Saving`);
  });
  useEffect(() => { if (!running) mission.reload(); }, [running]); // eslint-disable-line react-hooks/exhaustive-deps

  if (bug.error) return <ErrorBox message={bug.error} />;
  if (!bug.data) return <Loading label="Opening bug" />;
  const b: Bug = bug.data;
  const shot = artifact(b.evidence.screenshot);
  const retestShot = artifact(b.retest?.screenshot);

  async function run(fn: () => Promise<unknown>, after?: string) {
    setError(null);
    try { await fn(); if (after) setNote(after); } catch (e) { setError((e as Error).message); setRunning(false); }
  }
  const state = bugState(b);
  const fixed = state === "fixed";

  return (
    <div className="max-w-6xl">
      <div className="code"><Link href="/app/bugs" className="hover:text-hz">Bugs</Link> / <Link href={`/app/missions/${b.mission_id}`} className="hover:text-hz">{runCode(b.mission_id)}</Link> / Bug {b.bug_no.replace("BUG-", "")}</div>

      {/* impact report header */}
      <header className="panel relative mt-3 overflow-hidden">
        <div className={`h-2 ${fixed ? "bg-fixed" : state === "broken" ? "hazard-red" : "hazard"}`} />
        <div className="grid md:grid-cols-[auto_minmax(0,1fr)]">
          <div className="flex flex-col items-center justify-center gap-2 border-b border-line p-6 md:border-b-0 md:border-r">
            <CrashMark size={56} tone={fixed ? "fixed" : state === "broken" ? "bug" : "dim"} />
            <div className="code">Bug</div>
            <div className="reading -mt-1 text-6xl">{b.bug_no.replace("BUG-", "").padStart(2, "0")}</div>
          </div>
          <div className="p-6">
            <div className="flex flex-wrap items-center gap-3">
              <SeverityBadge severity={b.severity} /><Verdict bug={b} /><Proof text={b.retest?.reproduced ?? b.reproduced} /><Dummy persona={b.persona} />
            </div>
            <h1 className={`mt-3 font-display text-[40px] font-extrabold uppercase leading-[0.95] tracking-tight ${fixed ? "text-dim line-through decoration-fixed" : ""}`}>{b.title}</h1>
            <div className="mt-4 flex items-start gap-3 border-l-4 border-hz bg-hz/[0.06] px-4 py-3">
              <span className="font-display text-2xl font-extrabold leading-none text-hz">₹</span>
              <div className="text-[17px] font-medium">{b.impact}</div>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 border-t border-line px-6 py-3">
          <button className="btn btn-hz" onClick={() => { navigator.clipboard.writeText(b.fix_prompt); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
            {copied ? <Check className="size-3.5" /> : <ClipboardCopy className="size-3.5" />} {copied ? "Copied" : "Copy fix for your AI"}
          </button>
          <button className="btn" disabled={running} onClick={() => { setSince(Date.now() - 2000); setRunning(true); run(() => api.retest(b.uid), "Checking again in 2 fresh browsers"); }}>
            <RefreshCw className={`size-3.5 ${running ? "animate-spin" : ""}`} /> {running ? "Checking" : "Check if fixed"}
          </button>
          {mission.data?.is_demo ? (
            <button className="btn" title="Demo only: fixes this hidden bug in the demo shop" onClick={() =>
              run(() => api.demoFix(b.uid).then((r) => setNote(`Demo shop fixed (${r.planted_bug}). Now press Check if fixed.`)))}>
              <Wrench className="size-3.5" /> Apply demo fix
            </button>
          ) : null}
          {artifact(b.evidence.trace) && <a className="btn" href={artifact(b.evidence.trace)!} download><Download className="size-3.5" /> Recording (for developers)</a>}
          <BugExtraButtons open={extra} setOpen={setExtra} />
          {byPlace("bug").filter((m) => m.status !== "live").map((m) => (
            <Link key={m.id} href={moduleHref(m)} title={m.blurb} className="btn border-dashed text-dim">
              {m.name} <span className="font-mono text-[9px] tracking-widest text-faint">SOON</span>
            </Link>
          ))}
          {note && <span className="ml-2 flex items-center gap-2 font-mono text-[12px] text-hz"><span className="size-1.5 animate-blink bg-hz" />{note}</span>}
        </div>
      </header>
      {error && <div className="mt-3"><ErrorBox message={error} /></div>}
      <BugExtraPanel bug={b} open={extra} />

      <div className="mt-4 grid border border-line md:grid-cols-2">
        <div className="bg-panel p-5 md:border-r md:border-line">
          <div className="code text-fixed">What should happen</div><p className="mt-2 text-[15px]">{b.expected}</p>
        </div>
        <div className="bg-panel p-5">
          <div className="code text-bug">What happened</div><p className="mt-2 text-[15px]">{b.actual}</p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-5">
        <section className="panel lg:col-span-3">
          <SectionLabel n="01" right="the red box marks the problem">Screenshot</SectionLabel>
          <div className="viewfinder bg-black p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {shot ? <a href={shot} target="_blank"><img src={shot} alt={`Screenshot of ${b.title}`} className="w-full" /></a> : <p className="p-4 text-dim">No screenshot.</p>}
          </div>
          {retestShot && (
            <>
              <SectionLabel n="01b">After the fix: {b.retest?.status === "fixed" ? "fixed" : b.retest?.status.replace("_", " ")}</SectionLabel>
              <div className="bg-black p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={retestShot} alt="Screenshot from the latest re-test" className="w-full" />
              </div>
            </>
          )}
        </section>
        <div className="space-y-4 lg:col-span-2">
          <section className="panel">
            <SectionLabel n="02">How to make it happen</SectionLabel>
            <ol className="p-4 font-mono text-[12.5px]">
              {b.steps.map((s, i) => (
                <li key={i} className="flex gap-3 border-l border-line2 py-1 pl-3">
                  <span className="text-hz">{String(i + 1).padStart(2, "0")}</span><span>{s}</span>
                </li>
              ))}
            </ol>
            <div className="border-t border-line px-4 py-2 font-mono text-[11px] text-dim">Page: {b.location}{b.endpoint && b.endpoint !== b.location && <> · request: {b.endpoint}</>}</div>
          </section>
          <section className="panel">
            <SectionLabel n="03">Why it counts as a bug</SectionLabel>
            <div className="p-4">
              <div className="inline-block bg-hz px-2 py-0.5 font-mono text-[12px] font-semibold text-black">{b.rule}</div>
              <p className="mt-2 text-dim">{RULES[b.rule] ?? ""}</p>
              <p className="mt-2 font-mono text-[11px] text-dim">Seen {b.occurrences} time{b.occurrences === 1 ? "" : "s"} while testing. {b.evidence.detail}</p>
            </div>
          </section>
          <section className="panel">
            <SectionLabel n="04">History</SectionLabel>
            <ul className="p-4 text-[13px]">
              {(b.history ?? []).map((h, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-line py-1.5 last:border-0">
                  <span>{h.event}</span><span className="font-mono text-[11px] text-dim">{h.reproduced} · {new Date(h.at).toLocaleString()}</span>
                </li>
              ))}
            </ul>
          </section>
          {b.explanation && (
            <section className="border border-dashed border-hacker/60 p-4">
              <div className="code flex items-center gap-1.5 text-hacker"><Sparkles className="size-3.5" /> In simple words</div>
              <p className="mt-1.5">{b.explanation}</p>
            </section>
          )}
        </div>
      </div>

      <details className="panel group mt-4">
        <summary className="code cursor-pointer px-4 py-3 hover:text-ink"><span className="text-hz">05</span> Technical details (for developers)</summary>
        <div className="grid gap-4 border-t border-line p-4 font-mono text-[12px] md:grid-cols-2">
          <ul className="space-y-1">{b.evidence.network.length ? b.evidence.network.map((n, i) => (
            <li key={i}><span className={n.status >= 500 ? "text-bug" : n.status >= 400 ? "text-sus" : "text-fixed"}>{n.status}</span> {n.method} {n.path}</li>
          )) : <li className="text-dim">No requests recorded.</li>}</ul>
          <ul className="space-y-1">{b.evidence.console.length ? b.evidence.console.map((c, i) => <li key={i} className="text-bug">{c}</li>) : <li className="text-dim">No console errors.</li>}</ul>
        </div>
      </details>
      <details className="panel mt-4">
        <summary className="code cursor-pointer px-4 py-3 hover:text-ink"><span className="text-hz">06</span> Fix instructions to paste into your AI</summary>
        <pre className="whitespace-pre-wrap border-t border-line p-4 font-mono text-[12px] text-ink/90">{b.fix_prompt}</pre>
      </details>
    </div>
  );
}
