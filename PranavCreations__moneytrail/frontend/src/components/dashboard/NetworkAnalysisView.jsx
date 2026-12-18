import { useMemo, useState } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  Handle,
  Position,
  MarkerType,
} from "@xyflow/react";
import { ShieldAlert, Lock } from "lucide-react";
import { DEMO_FLOW_GRAPH } from "../../data/demoData";

const PAT_COLORS = {
  loop: "#EF4444",
  fan_in: "#F59E0B",
  pass_through: "#7955E8",
  ml_flagged: "#4169E1",
  normal: "#16A36A",
};

function AccountNode({ data }) {
  const color = PAT_COLORS[data.pattern] || PAT_COLORS.normal;
  return (
    <div
      className={`rounded-2xl px-3.5 py-2.5 bg-white/95 shadow-md border-2 transition ${
        data.frozen ? "ring-4 ring-[#4169E1]/30" : ""
      }`}
      style={{ borderColor: data.frozen ? "#4169E1" : color, minWidth: 132 }}
    >
      <Handle type="target" position={Position.Left} className="w-2! h-2! bg-slate-400!" />
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono-code text-xs font-bold text-[#171717]">{data.label}</span>
        {data.frozen ? (
          <Lock className="w-3.5 h-3.5 text-[#4169E1]" />
        ) : data.risk >= 0.7 ? (
          <ShieldAlert className="w-3.5 h-3.5" style={{ color }} />
        ) : null}
      </div>
      <div className="mt-0.5 flex items-center justify-between text-[10px]">
        <span className="text-[#777777]">{data.role}</span>
        <span className="font-semibold" style={{ color }}>
          {Math.round((data.risk || 0) * 100)}%
        </span>
      </div>
      <Handle type="source" position={Position.Right} className="w-2! h-2! bg-slate-400!" />
    </div>
  );
}

const nodeTypes = { accountNode: AccountNode };

export default function NetworkAnalysisView({
  graphData,
  freezePlan,
  patternFilter,
  onPatternChange,
  onInspectAccount,
  isLiveBackend,
}) {
  const [highlightFreeze, setHighlightFreeze] = useState(false);

  const freezeSet = useMemo(
    () => new Set((freezePlan?.freeze_accounts || []).map((f) => f.account)),
    [freezePlan]
  );

  const { nodes, edges } = useMemo(() => {
    if (!isLiveBackend || !graphData?.nodes?.length) {
      return {
        nodes: DEMO_FLOW_GRAPH.nodes.map((n) => ({
          ...n,
          type: "accountNode",
          data: { ...n.data, frozen: highlightFreeze && freezeSet.has(n.id) },
        })),
        edges: DEMO_FLOW_GRAPH.edges,
      };
    }

    // Cap live React Flow canvas to crisp, readable top nodes/edges
    const rawNodes = graphData.nodes.slice(0, 48);
    const allowedIds = new Set(rawNodes.map((n) => n.data.id));
    const rawEdges = graphData.edges
      .filter((e) => allowedIds.has(e.data.source) && allowedIds.has(e.data.target))
      .slice(0, 90);

    // Deterministic clean multi-ring layout grouped by pattern
    const cols = 6;
    const flowNodes = rawNodes.map((n, i) => {
      const d = n.data;
      const col = i % cols;
      const row = Math.floor(i / cols);
      return {
        id: d.id,
        type: "accountNode",
        position: { x: 40 + col * 210, y: 40 + row * 125 + (col % 2) * 30 },
        data: {
          label: d.id,
          role: d.primary_pattern.replace("_", " "),
          pattern: d.primary_pattern,
          risk: d.risk_score,
          frozen: highlightFreeze && freezeSet.has(d.id),
        },
      };
    });

    const flowEdges = rawEdges.map((e) => {
      const d = e.data;
      const pat = d.patterns?.[0] || "normal";
      const stroke = d.is_alert_edge ? PAT_COLORS[pat] || "#EF4444" : "#94A3B8";
      return {
        id: d.id,
        source: d.source,
        target: d.target,
        label: d.label,
        animated: Boolean(d.is_alert_edge),
        markerEnd: { type: MarkerType.ArrowClosed, color: stroke, width: 14, height: 14 },
        style: { stroke, strokeWidth: d.is_alert_edge ? 2.2 : 1.2 },
        labelStyle: { fontSize: 10, fill: "#475569", fontWeight: 600 },
      };
    });

    return { nodes: flowNodes, edges: flowEdges };
  }, [graphData, isLiveBackend, highlightFreeze, freezeSet]);

  return (
    <div className="space-y-4">
      <div className="liquid-glass rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-[#171717]">
            Interactive Transaction Network (React Flow)
          </h2>
          <p className="text-xs text-[#777777]">
            Showing {nodes.length} accounts &amp; {edges.length} directed transfers. Click any node to inspect its dossier.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {["all", "loop", "fan_in", "pass_through"].map((pat) => (
            <button
              key={pat}
              onClick={() => onPatternChange(pat)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                patternFilter === pat
                  ? "bg-[#4169E1] text-white"
                  : "bg-white/80 text-[#555555] border border-slate-200 hover:bg-white"
              }`}
            >
              {pat === "all" ? "All" : pat.replace("_", " ").toUpperCase()}
            </button>
          ))}
          <button
            onClick={() => setHighlightFreeze((v) => !v)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition cursor-pointer ${
              highlightFreeze
                ? "bg-[#16A36A] text-white border-[#16A36A]"
                : "bg-white/85 text-[#171717] border-slate-200 hover:bg-white"
            }`}
          >
            {highlightFreeze ? "Freeze Set Highlighted" : "Highlight Min-Harm Freeze"}
          </button>
        </div>
      </div>

      <div className="liquid-glass rounded-3xl p-2 h-[540px]">
        <div className="w-full h-full rounded-2xl overflow-hidden bg-white/85 border border-white">
          <ReactFlow
            key={`${patternFilter}-${nodes.length}-${isLiveBackend}`}
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodeClick={(_evt, node) => onInspectAccount(node.id)}
            fitView
          >
            <Background color="#CBD5E1" gap={20} />
            <Controls />
            <MiniMap
              nodeColor={(n) => PAT_COLORS[n.data?.pattern] || "#94A3B8"}
              maskColor="rgba(248, 249, 251, 0.7)"
            />
          </ReactFlow>
        </div>
      </div>
    </div>
  );
}
