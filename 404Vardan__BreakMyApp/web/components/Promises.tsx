"use client";

import Link from "next/link";
import { api } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { SectionLabel } from "@/components/brand";

const TONE = { kept: "text-fixed", broken: "text-bug", untested: "text-dim", found: "text-dim" } as const;
const WORD = { kept: "KEPT", broken: "BROKEN", untested: "NOT TESTED", found: "FOUND" } as const;

/** Promises the site makes to customers, and whether the shop kept them (Promise check). */
export default function Promises({ missionId, n }: { missionId: string; n: string }) {
  const p = useLoad(() => api.promises(missionId), [missionId]);
  const list = p.data?.promises ?? [];
  if (!list.length) return null;
  return (
    <section className="panel">
      <SectionLabel n={n} right="read from your own pages">Promises to customers</SectionLabel>
      <ul className="divide-y divide-line">
        {list.map((x) => (
          <li key={x.id} className="flex flex-wrap items-start gap-4 px-5 py-3">
            <span className={`w-24 shrink-0 font-mono text-[11px] tracking-widest ${TONE[x.status]}`}>{WORD[x.status]}</span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px]">&ldquo;{x.quote}&rdquo;</span>
              <span className="code mt-1 block text-faint">
                {x.page === "/" ? "home page" : x.page}{x.contract ? ` · tested as: ${x.contract}` : ""}{x.reason ? ` · ${x.reason}` : ""}
              </span>
            </span>
            {x.bug_id && <Link className="btn" href={`/app/bugs/${missionId}-${x.bug_id}`}>See the bug</Link>}
          </li>
        ))}
      </ul>
    </section>
  );
}
