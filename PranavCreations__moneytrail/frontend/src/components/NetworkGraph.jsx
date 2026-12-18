import { useEffect, useRef, useState } from "react";
import cytoscape from "cytoscape";

const PATTERN_COLORS = {
  loop: "#ef4444",
  fan_in: "#f97316",
  pass_through: "#eab308",
  ml_flagged: "#a855f7",
  normal: "#475569",
};

export default function NetworkGraph({
  graphData,
  selectedAccount,
  selectedAlert,
  freezeAccounts = [],
  onSelectAccount,
}) {
  const containerRef = useRef(null);
  const cyRef = useRef(null);
  const onSelectAccountRef = useRef(onSelectAccount);
  onSelectAccountRef.current = onSelectAccount;
  const [layoutName, setLayoutName] = useState("cose");
  const [selectedEdge, setSelectedEdge] = useState(null);

  useEffect(() => {
    if (!containerRef.current) return;
    setSelectedEdge(null);

    const nodes = (graphData?.nodes || []).map((n) => ({ ...n }));
    const edges = (graphData?.edges || []).map((e) => ({ ...e }));

    const cy = cytoscape({
      container: containerRef.current,
      elements: [...nodes, ...edges],
      style: [
        {
          selector: "node",
          style: {
            "background-color": (ele) =>
              PATTERN_COLORS[ele.data("primary_pattern")] || PATTERN_COLORS.normal,
            label: (ele) =>
              ele.data("is_flagged_rule") ||
              ele.data("classical_pred") ||
              ele.data("quantum_pred") ||
              ele.hasClass("highlighted") ||
              ele.hasClass("frozen")
                ? ele.data("id")
                : "",
            color: "#e2e8f0",
            "font-size": 9,
            "text-valign": "top",
            "text-margin-y": -4,
            width: (ele) => (ele.data("is_flagged_rule") ? 22 : 13),
            height: (ele) => (ele.data("is_flagged_rule") ? 22 : 13),
            "border-width": 1.5,
            "border-color": "#0f172a",
          },
        },
        {
          selector: "edge",
          style: {
            width: (ele) => (ele.data("is_alert_edge") ? 2.4 : 1),
            "line-color": (ele) => (ele.data("is_alert_edge") ? "#f87171" : "#334155"),
            "target-arrow-color": (ele) =>
              ele.data("is_alert_edge") ? "#f87171" : "#334155",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            opacity: (ele) => (ele.data("is_alert_edge") ? 0.92 : 0.45),
          },
        },
        {
          selector: "node.highlighted",
          style: {
            "border-width": 3,
            "border-color": "#38bdf8",
            width: 28,
            height: 28,
            label: "data(id)",
          },
        },
        {
          selector: "edge.highlighted",
          style: {
            width: 3.6,
            "line-color": "#38bdf8",
            "target-arrow-color": "#38bdf8",
            opacity: 1,
          },
        },
        {
          selector: "node.frozen",
          style: {
            "border-width": 4,
            "border-color": "#22d3ee",
            shape: "diamond",
            width: 28,
            height: 28,
            label: "data(id)",
          },
        },
      ],
      layout: {
        name: layoutName,
        animate: false,
        nodeRepulsion: 5500,
        idealEdgeLength: 70,
      },
    });

    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      if (id && onSelectAccountRef.current) onSelectAccountRef.current(id);
    });

    cy.on("tap", "edge", (evt) => {
      setSelectedEdge(evt.target.data());
    });

    cy.on("tap", (evt) => {
      if (evt.target === cy) {
        setSelectedEdge(null);
      }
    });

    cyRef.current = cy;
    return () => {
      cy.destroy();
      cyRef.current = null;
    };
  }, [graphData, layoutName]);

  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.elements().removeClass("highlighted");
    cy.nodes().removeClass("frozen");

    if (selectedAccount) {
      cy.getElementById(selectedAccount).addClass("highlighted");
    }
    if (selectedAlert) {
      const txSet = new Set(selectedAlert.tx_ids || []);
      const acctSet = new Set(selectedAlert.accounts || []);
      cy.nodes().forEach((n) => {
        if (acctSet.has(n.id())) n.addClass("highlighted");
      });
      cy.edges().forEach((e) => {
        if (txSet.has(e.id())) e.addClass("highlighted");
      });
    }
    if (freezeAccounts && freezeAccounts.length > 0) {
      const fSet = new Set(freezeAccounts);
      cy.nodes().forEach((n) => {
        if (fSet.has(n.id())) n.addClass("frozen");
      });
    }
  }, [graphData, layoutName, selectedAccount, selectedAlert, freezeAccounts]);

  const handleZoom = (factor) => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * factor,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  };

  const handleFit = () => {
    if (cyRef.current) cyRef.current.fit(undefined, 28);
  };

  const handleExportPng = () => {
    const cy = cyRef.current;
    if (!cy) return;
    const dataUrl = cy.png({ bg: "#090e1a", full: true, scale: 2 });
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = "moneytrail_network_graph.png";
    a.click();
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <div className="legend">
        <span className="legend-item">
          <span className="dot" style={{ background: PATTERN_COLORS.loop }} /> Loop
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: PATTERN_COLORS.fan_in }} /> Fan-In
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: PATTERN_COLORS.pass_through }} /> Pass-Through
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: PATTERN_COLORS.ml_flagged }} /> ML-Only
        </span>
        <span className="legend-item">
          <span className="dot" style={{ background: PATTERN_COLORS.normal }} /> Context Neighbor
        </span>
        <span style={{ marginLeft: "auto", display: "flex", gap: "5px", flexWrap: "wrap" }}>
          <select
            className="tab-btn"
            value={layoutName}
            onChange={(e) => setLayoutName(e.target.value)}
            aria-label="Graph layout"
          >
            <option value="cose">Force (CoSE)</option>
            <option value="circle">Circle</option>
            <option value="breadthfirst">Hierarchy</option>
          </select>
          <button className="tab-btn" onClick={() => handleZoom(1.25)} title="Zoom In">+</button>
          <button className="tab-btn" onClick={() => handleZoom(0.8)} title="Zoom Out">-</button>
          <button className="tab-btn" onClick={handleFit}>Fit</button>
          <button className="tab-btn" onClick={handleExportPng}>PNG</button>
        </span>
      </div>
      <div
        ref={containerRef}
        style={{
          width: "100%",
          height: "410px",
          background: "#090e1a",
          border: "1px solid #1e293b",
          borderRadius: "8px",
        }}
      />
      <div className="edge-inspector">
        {selectedEdge ? (
          <>
            <span>
              <strong>{selectedEdge.id}</strong>: {selectedEdge.source} → {selectedEdge.target}
            </span>
            <span>
              Amount: <strong>${Number(selectedEdge.amount).toLocaleString()}</strong> | Time:{" "}
              {selectedEdge.time}
            </span>
            <span>
              Patterns:{" "}
              {selectedEdge.patterns?.length ? selectedEdge.patterns.join(", ") : "context transfer"}
            </span>
          </>
        ) : (
          <span className="subtext">
            Tip: Click any node to open account investigation, or click an edge to inspect transfer metadata.
          </span>
        )}
      </div>
    </div>
  );
}
