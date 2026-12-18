"use client";

import { SectionLabel } from "./brand";

/** "What we didn't test": the honest limit of every test. */
export function Untested({ items, n = "--" }: { items?: { what: string; reason: string }[] | null; n?: string }) {
  const list = items ?? [];
  const reasons = Object.entries(list.reduce<Record<string, number>>((acc, i) => {
    acc[i.reason] = (acc[i.reason] ?? 0) + 1;
    return acc;
  }, {}));
  return (
    <section className="panel">
      <SectionLabel n={n} right={`${list.length} things`}>What we didn&apos;t test</SectionLabel>
      <div className="p-4">
        {list.length === 0 ? (
          <p className="text-dim">The AI tried everything it found within its time limit.</p>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap gap-2">
              {reasons.map(([reason, count]) => (
                <span key={reason} className="border border-line2 px-2 py-1 font-mono text-[10.5px] text-ink/80"><span className="text-hz">{count}×</span> {reason}</span>
              ))}
            </div>
            <ul className="max-h-40 space-y-0.5 overflow-y-auto font-mono text-[11px] text-dim">
              {list.slice(0, 40).map((i, k) => <li key={k} className="truncate">— {i.what}</li>)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}
