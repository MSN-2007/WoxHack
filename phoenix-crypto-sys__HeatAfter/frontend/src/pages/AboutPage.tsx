import React from "react";
import { AppShell } from "../components/layout/AppShell";
import { ErrorStateBanner } from "../components/shared/StatusPrimitives";
import { useHeatAfter } from "../hooks/useHeatAfterContext";

export const AboutPage: React.FC = () => {
  const { metadata, error, refreshCoreData } = useHeatAfter();

  return (
    <AppShell
      title="About & Data Transparency"
      subtitle="Model methodology, dataset provenance, formulas, and explicit scope limitations"
    >
      <div className="max-w-4xl space-y-6">
        {error && <ErrorStateBanner message={error} onRetry={() => void refreshCoreData()} />}

        <section className="rounded border border-[#DED9CE] bg-white p-6">
          <h2 className="font-display text-lg font-semibold">About HeatAfter</h2>
          <p className="mt-2 text-sm leading-relaxed text-[#525F70]">
            HeatAfter is an urban heat vulnerability simulation platform that explores how extreme
            heat can trigger cascading stress across interconnected infrastructure. Built by{" "}
            <span className="font-medium text-[#141923]">Team Nexus</span> for WoxHack Problem
            Statement <span className="font-mono-num">8.3</span> (Hyderabad, Telangana, India pilot).
          </p>
        </section>

        <section className="rounded border border-[#DED9CE] bg-white p-6">
          <h2 className="font-display text-lg font-semibold">
            Synthetic/Hybrid Hyderabad Demonstration Dataset
          </h2>
          <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="rounded border border-[#ECE8DF] bg-[#F6F4EF] p-3">
              <p className="text-[#525F70]">Dataset Version</p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#141923]">
                {metadata?.dataset_version || "2.0.0-starter-hybrid"}
              </p>
            </div>
            <div className="rounded border border-[#ECE8DF] bg-[#F6F4EF] p-3">
              <p className="text-[#525F70]">Data Status & Confidence</p>
              <p className="mt-0.5 font-mono-num font-semibold text-[#141923]">
                {metadata?.data_status || "synthetic_hybrid_scenario_input"} (
                {metadata?.confidence || "low_prototype_scenario"})
              </p>
            </div>
          </div>
          <ul className="mt-4 space-y-1.5 text-xs leading-relaxed text-[#525F70]">
            <li>
              • Contains 14 Hyderabad demonstration zones with baseline temperature, four sector
              stress indices, cascade strength, and locality anchor coordinates.
            </li>
            <li>• {metadata?.temperature_disclaimer}</li>
            <li>• {metadata?.coordinate_disclaimer}</li>
            <li>• {metadata?.missing_exposure_policy}</li>
          </ul>
        </section>

        <section className="rounded border border-[#DED9CE] bg-white p-6">
          <h2 className="font-display text-lg font-semibold">Methodology & Core Formulas</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-[#525F70]">
            <li>Load and validate zone-level scenario inputs (JSON/CSV parity, bounds [0, 1]).</li>
            <li>Calculate direct heat-induced stress and exogenous grid/water/transport shocks.</li>
            <li>
              Propagate infrastructure impacts through a 1-pass topological dependency DAG
              (<span className="font-mono-num text-xs">Electricity → Water &amp; Transport → Healthcare</span>)
              to avoid circular runaway feedback loops.
            </li>
            <li>Calculate direct risk and cascade contribution separately.</li>
            <li>Rank zones and compute rank shifts against baseline.</li>
            <li>Evaluate LOW, CENTRAL, and HIGH assumption sensitivity bands.</li>
            <li>Generate score-tied preparedness recommendations.</li>
          </ol>

          <div className="mt-4 space-y-2 rounded border border-[#252C38] bg-[#0E1116] p-4 font-mono-num text-xs text-[#F4F1EA]">
            <p className="text-[#94A0B3]">// Canonical Baseline Formulas (FORMULAS.md)</p>
            <p>risk_direct = (power_stress + water_stress + transport_stress + hospital_stress) / 4</p>
            <p>risk_score  = clamp(risk_direct + 0.10 * effective_cascade_strength, 0, 1)</p>
            <p className="pt-1 text-[#94A0B3]">// Smooth Headroom-Attenuated Delta</p>
            <p>delta_stress = min(1 - base_stress, raw_response * (1 - base_stress))</p>
          </div>
        </section>

        <section className="rounded border border-[#DED9CE] bg-white p-6">
          <h2 className="font-display text-lg font-semibold">Technology Stack</h2>
          <div className="mt-3 flex flex-wrap gap-2 font-mono-num text-xs">
            {[
              "Python 3.11",
              "FastAPI",
              "Pydantic",
              "Pandas",
              "NumPy",
              "SQLAlchemy",
              "SQLite (MySQL-ready)",
              "Pytest",
              "React + TypeScript",
              "MapLibre GL JS",
              "Deck.gl",
            ].map((tech) => (
              <span
                key={tech}
                className="rounded border border-[#DED9CE] bg-[#F6F4EF] px-2.5 py-1 text-[#141923]"
              >
                {tech}
              </span>
            ))}
          </div>
        </section>

        <section className="rounded border border-[#B91C1C]/30 bg-[#B91C1C]/5 p-6">
          <h2 className="font-display text-lg font-semibold text-[#B91C1C]">
            Explicit Limitations
          </h2>
          <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-[#525F70]">
            <li>• Demonstration dataset rather than verified live utility or meteorological telemetry.</li>
            <li>• No claim of real-time infrastructure monitoring or satellite LST calibration.</li>
            <li>• No claim of statistically calibrated outage probabilities.</li>
            <li>• Locality anchors are points, not official administrative ward polygon boundaries.</li>
            <li>• Results vary with model sensitivity assumptions (see Uncertainty page).</li>
          </ul>
        </section>
      </div>
    </AppShell>
  );
};
