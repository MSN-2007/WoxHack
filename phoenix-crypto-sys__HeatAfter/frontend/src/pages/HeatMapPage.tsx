import React, { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { fetchMapGeoJSON } from "../api/geojson";
import { AppShell } from "../components/layout/AppShell";
import {
  HyderabadMap3D,
  MAP_LAYER_OPTIONS,
  type MapLayerMode,
} from "../components/maps/HyderabadMap3D";
import { ErrorStateBanner, LoadingPanel } from "../components/shared/StatusPrimitives";
import { ZoneInspectorPanel } from "../components/shared/ZoneInspectorPanel";
import { useHeatAfter } from "../hooks/useHeatAfterContext";
import type { GeoJSONResponse } from "../types/api";

export const HeatMapPage: React.FC = () => {
  const { baselineGeoJSON, activeSimulation } = useHeatAfter();
  const [layerMode, setLayerMode] = useState<MapLayerMode>("overall_risk");
  const [showHeatmap, setShowHeatmap] = useState(true);
  const [selectedZoneSlug, setSelectedZoneSlug] = useState<string | null>("dilsukhnagar");
  const [geojson, setGeojson] = useState<GeoJSONResponse | null>(baselineGeoJSON);
  const [loadingMap, setLoadingMap] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    if (!activeSimulation) {
      setGeojson(baselineGeoJSON);
      return;
    }

    setLoadingMap(true);
    setMapError(null);
    const s = activeSimulation.input_scenario;
    fetchMapGeoJSON({
      target_temp_c: s.target_temp_c ?? undefined,
      delta_temp_c: s.delta_temp_c ?? undefined,
      grid_capacity_reduction_pct: s.grid_capacity_reduction_pct,
      water_disruption_input: s.water_disruption_input,
      transport_disruption_input: s.transport_disruption_input,
      assumption_profile: s.assumption_profile,
    })
      .then((res) => {
        if (active) setGeojson(res);
      })
      .catch((err) => {
        if (active) {
          setMapError(err instanceof Error ? err.message : "Unable to load scenario GeoJSON.");
        }
      })
      .finally(() => {
        if (active) setLoadingMap(false);
      });

    return () => {
      active = false;
    };
  }, [activeSimulation, baselineGeoJSON]);

  return (
    <AppShell
      title="Interactive 3D Heat Map"
      subtitle="Hyderabad locality anchors rendered via MapLibre GL JS & Deck.gl"
      darkSurface
      actions={
        <button
          type="button"
          onClick={() => setShowHeatmap((v) => !v)}
          className={`inline-flex items-center gap-1.5 rounded border px-3 py-1.5 text-xs font-medium transition ${
            showHeatmap
              ? "border-[#D95D24] bg-[#D95D24]/20 text-[#FDBA74]"
              : "border-[#252C38] bg-[#151A22] text-[#94A0B3]"
          }`}
        >
          <Flame className="h-3.5 w-3.5" />
          Heatmap {showHeatmap ? "On" : "Off"}
        </button>
      }
    >
      <div className="space-y-4">
        {/* Compact layer selector bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded border border-[#252C38] bg-[#151A22] px-3 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Map layer selector">
            {MAP_LAYER_OPTIONS.map((opt) => {
              const active = layerMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayerMode(opt.id)}
                  className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? "bg-[#F4F1EA] text-[#0E1116]"
                      : "text-[#94A0B3] hover:bg-[#1E2530] hover:text-white"
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: opt.color }}
                  />
                  {opt.label}
                </button>
              );
            })}
          </div>
          <span className="font-mono-num text-[11px] text-[#94A0B3]">
            Click any locality column to inspect drivers
          </span>
        </div>

        {mapError && <ErrorStateBanner message={mapError} />}

        {loadingMap && !geojson ? (
          <LoadingPanel label="Loading GeoJSON features…" />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className={selectedZoneSlug ? "lg:col-span-8" : "lg:col-span-12"}>
              <HyderabadMap3D
                geojson={geojson}
                layerMode={layerMode}
                selectedZoneSlug={selectedZoneSlug}
                onSelectZone={(slug) => setSelectedZoneSlug(slug)}
                showHeatmap={showHeatmap}
                heightClass="h-[580px] lg:h-[640px]"
              />
            </div>

            {selectedZoneSlug && (
              <div className="lg:col-span-4 lg:h-[640px]">
                <ZoneInspectorPanel
                  zoneSlug={selectedZoneSlug}
                  onClose={() => setSelectedZoneSlug(null)}
                  dark
                />
              </div>
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
};
