"use client";

import Link from "next/link";
import { bugState, type Bug } from "@/lib/api";
import { CrashMark } from "./brand";
import { Dummy, SeverityBadge, Verdict } from "./ui";

/** An impact report: stripe on the left says confirmed (red) or fixed (green). */
export default function BugCard({ bug, compact }: { bug: Bug; compact?: boolean }) {
  const state = bugState(bug);
  const fixed = state === "fixed";
  return (
    <Link href={`/app/bugs/${bug.uid}`} className="group panel flex animate-enter transition-colors hover:border-line2 hover:bg-raise">
      <div className={`w-1.5 shrink-0 ${fixed ? "bg-fixed" : state === "broken" ? "hazard-red" : "bg-sus"}`} />
      <div className="min-w-0 flex-1 p-3">
        <div className="flex items-center gap-2">
          <CrashMark size={14} tone={fixed ? "fixed" : state === "broken" ? "bug" : "dim"} />
          <span className="whitespace-nowrap font-mono text-[10.5px] tracking-[0.12em] text-dim">BUG {bug.bug_no.replace("BUG-", "")}</span>
          <SeverityBadge severity={bug.severity} />
          {compact ? <span className="ml-auto"><Dummy persona={bug.persona} showName={false} /></span> : <span className="ml-auto"><Verdict bug={bug} /></span>}
        </div>
        <div className={`mt-1.5 font-medium leading-snug ${fixed ? "text-dim line-through decoration-fixed/70" : "text-ink"}`}>{bug.title}</div>
        {!compact && (
          <>
            <div className="mt-2 border-l-2 border-hz pl-2 text-[13px] text-ink/85">{bug.impact}</div>
            <div className="mt-2.5 flex flex-wrap items-center gap-3">
              <Dummy persona={bug.persona} />
              <span className="font-mono text-[11px] text-dim">on {bug.location}</span>
              <span className="ml-auto font-mono text-[11px] text-hz">{bug.retest?.reproduced ? `checked again: broke ${bug.retest.reproduced}` : `broke ${bug.reproduced}`}</span>
            </div>
          </>
        )}
      </div>
    </Link>
  );
}
