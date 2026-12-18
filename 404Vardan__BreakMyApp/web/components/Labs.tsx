"use client";

import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { SectionLabel } from "@/components/brand";

const SEV = { high: "text-bug", medium: "text-sus", low: "text-dim", info: "text-faint" } as const;

/** Extra checks: measurements and plain checks, listed apart from proven bugs (they don't change the score). */
export default function Labs({ missionId, n }: { missionId: string; n: string }) {
  const r = useLoad(() => api.labs(missionId), [missionId]);
  const labs = r.data?.labs ?? [];
  if (!labs.length) return null;
  return (
    <section className="panel">
      <SectionLabel n={n} right="to review · not counted in the score">Extra checks</SectionLabel>
      <div className="divide-y divide-line">
        {labs.map((lab) => {
          const issues = lab.findings.filter((f) => f.severity !== "info");
          const info = lab.findings.filter((f) => f.severity === "info");
          return (
            <details key={lab.id} className="group" open={issues.length > 0 && issues.length <= 4}>
              <summary className="flex cursor-pointer flex-wrap items-center gap-4 px-5 py-3 hover:bg-raise">
                <span className="w-44 font-display text-lg font-bold uppercase leading-none">{lab.name}</span>
                <span className={`font-mono text-[11px] tracking-widest ${lab.error ? "text-sus" : issues.length ? "text-sus" : "text-fixed"}`}>
                  {lab.error ? "DIDN'T FINISH" : issues.length ? `${issues.length} TO REVIEW` : "ALL CLEAR"}
                </span>
                <span className="text-[13px] text-dim">{lab.summary}</span>
              </summary>
              <ul className="space-y-1 px-5 pb-4">
                {issues.map((f, i) => (
                  <li key={i} className="grid grid-cols-[80px_120px_1fr] gap-3 text-[13.5px]">
                    <span className={`font-mono text-[10px] uppercase tracking-widest ${SEV[f.severity]}`}>{f.severity}</span>
                    <span className="truncate font-mono text-[12px] text-dim">{f.page}</span>
                    <span>{f.what}{f.detail && <span className="text-dim"> · {f.detail}</span>}</span>
                  </li>
                ))}
                {info.map((f, i) => (
                  <li key={`i${i}`} className="grid grid-cols-[80px_120px_1fr] gap-3 text-[13px] text-dim">
                    <span /><span className="truncate font-mono text-[12px]">{f.page}</span><span>{f.what}{f.detail && ` · ${f.detail}`}</span>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>
    </section>
  );
}
