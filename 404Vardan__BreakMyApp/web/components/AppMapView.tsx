"use client";

import "@xyflow/react/dist/style.css";
import { Background, Controls, MarkerType, ReactFlow, ReactFlowProvider, useReactFlow, type Edge, type Node } from "@xyflow/react";
import { useEffect, useMemo } from "react";
import type { AppMap, MapNode } from "@/lib/api";

// grey untested, white OK, amber suspect, red bug, green fixed
export const NODE_COLOUR: Record<string, string> = {
  untested: "#57544b", ok: "#f2f0e6", suspect: "#ff8a00", bug: "#ff2e2e", fixed: "#3ddc84",
};

function nodeState(n: MapNode) {
  return n.status;
}

/** Columns: pages by link depth from the home page, then forms beside them, then API endpoints. */
function layout(map: AppMap, compact: boolean): { nodes: Node[]; edges: Edge[] } {
  const colW = compact ? 190 : 260, rowH = compact ? 46 : 64;
  const pages = map.nodes.filter((n) => n.kind === "page");
  const forms = map.nodes.filter((n) => n.kind === "form");
  const endpoints = map.nodes.filter((n) => n.kind === "endpoint");
  const depth: Record<string, number> = {};
  const root = pages.find((p) => p.key === "/")?.key ?? pages[0]?.key;
  if (root) {
    depth[root] = 0;
    const queue = [root];
    while (queue.length) {
      const k = queue.shift()!;
      for (const e of map.edges) {
        if (e.kind === "links_to" && e.from === k && depth[e.to] === undefined && pages.some((p) => p.key === e.to)) {
          depth[e.to] = depth[k] + 1;
          queue.push(e.to);
        }
      }
    }
  }
  pages.forEach((p) => { if (depth[p.key] === undefined) depth[p.key] = 1; });
  const maxDepth = Math.max(0, ...Object.values(depth));
  const rows: Record<number, number> = {};
  const pos: Record<string, { x: number; y: number }> = {};
  for (const p of pages) {
    const d = depth[p.key];
    rows[d] = (rows[d] ?? 0) + 1;
    pos[p.key] = { x: d * colW, y: (rows[d] - 1) * rowH };
  }
  if (compact) {
    // the live panel is tall and narrow: stack pages, forms and API in a two-column grid
    let y = 0;
    for (const group of [[...pages].sort((a, b) => depth[a.key] - depth[b.key]), forms, endpoints]) {
      group.forEach((n, i) => { pos[n.key] = { x: (i % 2) * 140, y: y + Math.floor(i / 2) * 34 }; });
      y += Math.ceil(group.length / 2) * 34 + (group.length ? 22 : 0);
    }
  } else {
    forms.forEach((f, i) => { pos[f.key] = { x: (maxDepth + 1) * colW, y: i * rowH }; });
    endpoints.forEach((e, i) => { pos[e.key] = { x: (maxDepth + 2) * colW + 40, y: i * (rowH - 8) }; });
  }

  const nodes: Node[] = map.nodes.map((n) => {
    const colour = NODE_COLOUR[nodeState(n)] ?? NODE_COLOUR.ok;
    const hot = n.status === "bug" || n.status === "suspect" || n.status === "fixed";
    return {
      id: n.key,
      position: pos[n.key] ?? { x: 0, y: 0 },
      data: { label: n.kind === "form" ? n.label.split(" (")[0] : n.label, raw: n },
      draggable: false,
      style: {
        background: hot ? `${colour}22` : "#111111",
        color: n.status === "ok" ? (n.kind === "endpoint" ? "#8f8b7c" : "#f2f0e6") : colour,
        border: `${hot ? 2 : 1}px solid ${hot ? colour : n.kind === "form" ? "#ffd40066" : "#333333"}`,
        borderRadius: 0,
        fontFamily: n.kind === "page" ? "var(--font-sans)" : "var(--font-mono)",
        fontWeight: n.kind === "page" ? 600 : 400,
        fontSize: compact ? 10 : 12,
        padding: compact ? "5px 7px" : "8px 12px",
        width: compact ? 132 : 210,
        whiteSpace: "nowrap" as const, overflow: "hidden", textOverflow: "ellipsis",
        textAlign: "left" as const,
        boxShadow: hot ? `0 0 0 4px ${colour}1a, 0 0 22px -2px ${colour}88` : "none",
        transition: "all 400ms ease",
      },
    };
  });
  const keys = new Set(map.nodes.map((n) => n.key));
  const edges: Edge[] = compact ? [] : map.edges.filter((e) => keys.has(e.from) && keys.has(e.to)).map((e) => ({
    id: `${e.from}->${e.to}:${e.kind}`, source: e.from, target: e.to,
    style: { stroke: e.kind === "contains" ? "#ffd40055" : "#3a3a3a", strokeWidth: 1.2, strokeDasharray: e.kind === "contains" ? "4 4" : undefined },
    markerEnd: { type: MarkerType.ArrowClosed, color: "#3a3a3a", width: 14, height: 14 },
  }));
  return { nodes, edges };
}

function Graph({ map, compact, onSelect, filter }: Props) {
  const { fitView } = useReactFlow();
  const shown = useMemo<AppMap>(() => {
    if (!filter || filter === "all") return map;
    const nodes = map.nodes.filter((n) =>
      filter === "bugs" ? n.status === "bug" || n.status === "suspect" || n.status === "fixed" : n.kind === filter);
    return { nodes, edges: map.edges };
  }, [map, filter]);
  const { nodes, edges } = useMemo(() => layout(shown, !!compact), [shown, compact]);
  useEffect(() => {
    const t = setTimeout(() => fitView({ padding: 0.15, duration: 300 }), 50);
    return () => clearTimeout(t);
  }, [nodes.length, fitView]);
  return (
    <ReactFlow nodes={nodes} edges={edges} fitView nodesConnectable={false} nodesDraggable={false}
      minZoom={0.2} proOptions={{ hideAttribution: true }}
      onNodeClick={(_, n) => onSelect?.((n.data as { raw: MapNode }).raw)}>
      <Background color="#2a2a2a" gap={24} size={1} />
      {!compact && <Controls showInteractive={false} />}
    </ReactFlow>
  );
}

type Props = { map: AppMap; compact?: boolean; onSelect?: (n: MapNode) => void; filter?: string };

export default function AppMapView(props: Props) {
  return (
    <ReactFlowProvider>
      <Graph {...props} />
    </ReactFlowProvider>
  );
}
