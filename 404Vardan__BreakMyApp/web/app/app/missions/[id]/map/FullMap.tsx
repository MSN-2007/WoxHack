"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { api, type MapNode } from "@/lib/api";
import { useLoad } from "@/lib/useLoad";
import { useMissionId } from "@/lib/useMissionId";
import AppMapView, { NODE_COLOUR } from "@/components/AppMapView";
import BugCard from "@/components/BugCard";
import { Empty, ErrorBox, Loading } from "@/components/ui";

const FILTERS = [["all", "Everything"], ["page", "Pages"], ["form", "Forms"], ["endpoint", "Hidden requests"], ["bugs", "Only problems"]];
const SOURCE: Record<string, string> = { crawl: "Found by clicking links", "api-description": "Listed in the app's own request guide", network: "Spotted while the page loaded" };
const STATUS: Record<string, string> = { untested: "Not tested", ok: "Fine", suspect: "Being checked", bug: "Bug", fixed: "Fixed" };

export default function FullMap() {
  const { id, none, error: idError } = useMissionId("/map");
  const map = useLoad(() => (id ? api.map(id) : Promise.resolve(null)), [id], 3000);
  const bugs = useLoad(() => (id ? api.bugs({ mission_id: id }) : Promise.resolve([])), [id], 5000);
  const [filter, setFilter] = useState("all");
  const [picked, setPicked] = useState<MapNode | null>(null);

  if (idError || map.error) return <ErrorBox message={(idError ?? map.error)!} />;
  if (none) return <Empty title="No tests yet" />;
  if (!map.data) return <Loading label="Loading map" />;

  const linked = (bugs.data ?? []).filter((b) => picked && (b.location === picked.key || picked.key.startsWith(b.location + "#")));
  const counts = map.data.nodes.reduce<Record<string, number>>((a, n) => ({ ...a, [n.kind]: (a[n.kind] ?? 0) + 1 }), {});

  return (
    <div className="flex h-[calc(100vh-6.5rem)] flex-col">
      <div className="mb-3 flex flex-wrap items-center gap-x-5 gap-y-2">
        <div className="flex">
          {FILTERS.map(([k, label]) => (
            <button key={k} onClick={() => setFilter(k)} className={`btn -ml-px py-1.5 ${filter === k ? "btn-hz relative z-10" : ""}`}>{label}</button>
          ))}
        </div>
        <div className="code flex flex-wrap gap-4">
          {Object.entries({ ok: "Fine", suspect: "Being checked", bug: "Bug", fixed: "Fixed" }).map(([k, l]) => (
            <span key={k} className="flex items-center gap-1.5"><span className="size-2.5" style={{ background: NODE_COLOUR[k] }} />{l}</span>
          ))}
        </div>
        <span className="ml-auto text-[12.5px] text-dim">{counts.page ?? 0} pages · {counts.form ?? 0} forms · {counts.endpoint ?? 0} hidden requests · click any box for details</span>
      </div>
      <div className="relative flex min-h-0 flex-1 gap-3">
        <div className="panel min-h-0 flex-1 overflow-hidden"><AppMapView map={map.data} filter={filter} onSelect={setPicked} /></div>
        {picked && (
          <aside className="panel w-96 shrink-0 animate-enter overflow-y-auto p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="code">{picked.kind}</div>
                <div className="font-mono text-sm font-semibold">{picked.label}</div>
              </div>
              <button onClick={() => setPicked(null)} className="text-dim hover:text-ink"><X className="size-4" /></button>
            </div>
            <div className="mt-3 space-y-1 text-sm">
              <div><span className="text-dim">Status: </span><span style={{ color: NODE_COLOUR[picked.status] }}>{STATUS[picked.status] ?? picked.status}</span></div>
              <div><span className="text-dim">How we found it: </span>{SOURCE[picked.source] ?? picked.source}</div>
              {Object.entries(picked.meta ?? {}).filter(([, v]) => v !== null && v !== "").map(([k, v]) => (
                <div key={k}><span className="text-dim">{k.replace("_", " ")}: </span><span className="font-mono text-xs">{Array.isArray(v) ? v.join(", ") : String(v)}</span></div>
              ))}
            </div>
            <div className="mt-4 code">Bugs on this part</div>
            <div className="mt-2 space-y-2">
              {linked.length ? linked.map((b) => <BugCard key={b.uid} bug={b} compact />) : <p className="text-sm text-dim">No bugs proven here.</p>}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
