import React, { useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { MapboxOverlay } from "@deck.gl/mapbox";
import { ColumnLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import { RotateCcw } from "lucide-react";
import type { GeoJSONFeature, GeoJSONResponse } from "../../types/api";

export type MapLayerMode =
  | "overall_risk"
  | "power_stress"
  | "water_stress"
  | "transport_stress"
  | "hospital_stress"
  | "heat_intensity"
  | "cascade_strength";

export const MAP_LAYER_OPTIONS: {
  id: MapLayerMode;
  label: string;
  color: string;
}[] = [
  { id: "overall_risk", label: "Overall Risk", color: "#D95D24" },
  { id: "power_stress", label: "Electricity", color: "#2563EB" },
  { id: "water_stress", label: "Water", color: "#0D9488" },
  { id: "transport_stress", label: "Transport", color: "#B45309" },
  { id: "hospital_stress", label: "Healthcare", color: "#DC2626" },
  { id: "heat_intensity", label: "Heat Intensity", color: "#EA580C" },
  { id: "cascade_strength", label: "Cascade Impact", color: "#6D5CAE" },
];

const HYDERABAD_CENTER: [number, number] = [78.445, 17.405];
const DEFAULT_ZOOM = 10.6;
const DEFAULT_PITCH = 48;
const DEFAULT_BEARING = -12;

const CARTO_DARK_STYLE =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const FALLBACK_RASTER_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    "carto-dark": {
      type: "raster",
      tiles: [
        "https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
        "https://b.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
      ],
      tileSize: 256,
      attribution: "© OpenStreetMap contributors © CARTO",
    },
  },
  layers: [
    {
      id: "background",
      type: "background",
      paint: { "background-color": "#0E1116" },
    },
    {
      id: "carto-dark-tiles",
      type: "raster",
      source: "carto-dark",
      paint: { "raster-opacity": 0.9 },
    },
  ],
};

function getMetricValue(f: GeoJSONFeature, mode: MapLayerMode): number {
  const p = f.properties;
  switch (mode) {
    case "power_stress":
      return p.power_stress;
    case "water_stress":
      return p.water_stress;
    case "transport_stress":
      return p.transport_stress;
    case "hospital_stress":
      return p.hospital_stress;
    case "heat_intensity":
      return p.heat_intensity;
    case "cascade_strength":
      return p.cascade_strength;
    case "overall_risk":
    default:
      return p.risk_score;
  }
}

function getMetricColor(f: GeoJSONFeature, mode: MapLayerMode): [number, number, number] {
  const v = getMetricValue(f, mode);
  switch (mode) {
    case "power_stress":
      return [37, Math.round(99 + 90 * (1 - v)), 235];
    case "water_stress":
      return [13, Math.round(148 + 40 * (1 - v)), 136];
    case "transport_stress":
      return [217, Math.round(150 - 70 * v), 20];
    case "hospital_stress":
      return [220, Math.round(120 - 85 * v), 38];
    case "heat_intensity":
      return [235, Math.round(150 - 95 * v), 36];
    case "cascade_strength":
      return [109, 92, 174];
    case "overall_risk":
    default:
      return f.properties.color_rgb;
  }
}

interface HyderabadMap3DProps {
  geojson: GeoJSONResponse | null;
  layerMode?: MapLayerMode;
  selectedZoneSlug?: string | null;
  onSelectZone?: (zoneSlug: string) => void;
  interactive?: boolean;
  showHeatmap?: boolean;
  heightClass?: string;
}

export const HyderabadMap3D: React.FC<HyderabadMap3DProps> = ({
  geojson,
  layerMode = "overall_risk",
  selectedZoneSlug = null,
  onSelectZone,
  interactive = true,
  showHeatmap = true,
  heightClass = "h-[520px]",
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const overlayRef = useRef<MapboxOverlay | null>(null);
  const [hoverInfo, setHoverInfo] = useState<{
    x: number;
    y: number;
    feature: GeoJSONFeature;
  } | null>(null);
  const [mapReady, setMapReady] = useState(false);

  const features = useMemo(() => geojson?.features || [], [geojson]);

  // Initialize MapLibre + Deck.gl overlay once
  useEffect(() => {
    if (!containerRef.current) return;

    let fallbackApplied = false;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: CARTO_DARK_STYLE,
      center: HYDERABAD_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: DEFAULT_PITCH,
      bearing: DEFAULT_BEARING,
      interactive,
      attributionControl: { compact: true },
    });

    if (interactive) {
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    }

    const overlay = new MapboxOverlay({
      interleaved: false,
      layers: [],
    });
    map.addControl(overlay as unknown as maplibregl.IControl);

    map.on("load", () => {
      setMapReady(true);
    });

    map.on("error", () => {
      if (!fallbackApplied) {
        fallbackApplied = true;
        try {
          map.setStyle(FALLBACK_RASTER_STYLE);
        } catch {
          // Ignore style switch error if unmounted
        }
      }
    });

    mapRef.current = map;
    overlayRef.current = overlay;

    return () => {
      setMapReady(false);
      map.remove();
      mapRef.current = null;
      overlayRef.current = null;
    };
  }, [interactive]);

  // Smooth camera focus when a zone is selected
  useEffect(() => {
    if (!mapRef.current || !mapReady || !selectedZoneSlug || !interactive) return;
    const target = features.find((f) => f.properties.zone_slug === selectedZoneSlug);
    if (!target) return;
    mapRef.current.flyTo({
      center: target.geometry.coordinates,
      zoom: 12.1,
      pitch: 54,
      duration: 700,
    });
  }, [selectedZoneSlug, features, mapReady, interactive]);

  // Update Deck.gl layers whenever data, active metric, or selection changes
  useEffect(() => {
    if (!overlayRef.current) return;

    const layers: unknown[] = [];

    if (showHeatmap && features.length > 0) {
      layers.push(
        new HeatmapLayer<GeoJSONFeature>({
          id: "hyderabad-heat-intensity",
          data: features,
          getPosition: (d) => d.geometry.coordinates,
          getWeight: (d) =>
            layerMode === "overall_risk"
              ? d.properties.heat_intensity
              : Math.max(0.05, getMetricValue(d, layerMode)),
          radiusPixels: 72,
          intensity: 1.15,
          threshold: 0.08,
          opacity: layerMode === "heat_intensity" ? 0.65 : 0.34,
          colorRange: [
            [30, 41, 59, 40],
            [217, 119, 6, 130],
            [217, 93, 36, 190],
            [185, 28, 28, 235],
          ],
        })
      );
    }

    layers.push(
      new ScatterplotLayer<GeoJSONFeature>({
        id: "hyderabad-zone-anchors",
        data: features,
        pickable: true,
        stroked: true,
        filled: true,
        radiusUnits: "meters",
        getPosition: (d) => d.geometry.coordinates,
        getRadius: (d) =>
          d.properties.zone_slug === selectedZoneSlug ? 850 : 620,
        getFillColor: (d) => [...getMetricColor(d, layerMode), 95],
        getLineColor: (d) =>
          d.properties.zone_slug === selectedZoneSlug
            ? [244, 241, 234, 255]
            : [...getMetricColor(d, layerMode), 220],
        lineWidthMinPixels: 1.5,
        onClick: (info) => {
          if (info.object && onSelectZone) {
            onSelectZone(info.object.properties.zone_slug);
          }
        },
        onHover: (info) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              feature: info.object as GeoJSONFeature,
            });
          } else {
            setHoverInfo(null);
          }
        },
      })
    );

    layers.push(
      new ColumnLayer<GeoJSONFeature>({
        id: "hyderabad-3d-columns",
        data: features,
        diskResolution: 16,
        radius: 390,
        extruded: true,
        pickable: true,
        elevationScale: 1,
        getPosition: (d) => d.geometry.coordinates,
        getElevation: (d) => {
          const val = getMetricValue(d, layerMode);
          return Math.max(120, val * 2600);
        },
        getFillColor: (d) => {
          const [r, g, b] = getMetricColor(d, layerMode);
          const alpha = d.properties.zone_slug === selectedZoneSlug ? 255 : 215;
          return [r, g, b, alpha];
        },
        getLineColor: (d) =>
          d.properties.zone_slug === selectedZoneSlug
            ? [255, 255, 255, 255]
            : [20, 25, 35, 160],
        stroked: true,
        lineWidthMinPixels: 1,
        updateTriggers: {
          getElevation: [layerMode],
          getFillColor: [layerMode, selectedZoneSlug],
        },
        onClick: (info) => {
          if (info.object && onSelectZone) {
            onSelectZone(info.object.properties.zone_slug);
          }
        },
        onHover: (info) => {
          if (info.object) {
            setHoverInfo({
              x: info.x,
              y: info.y,
              feature: info.object as GeoJSONFeature,
            });
          } else {
            setHoverInfo(null);
          }
        },
      })
    );

    layers.push(
      new TextLayer<GeoJSONFeature>({
        id: "hyderabad-zone-labels",
        data: features,
        getPosition: (d) => [
          d.geometry.coordinates[0],
          d.geometry.coordinates[1],
          Math.max(150, getMetricValue(d, layerMode) * 2600) + 180,
        ],
        getText: (d) => `#${d.properties.scenario_rank} ${d.properties.zone}`,
        getSize: 11,
        getColor: [244, 241, 234, 230],
        getTextAnchor: "middle",
        getAlignmentBaseline: "bottom",
        fontFamily: "DM Sans, sans-serif",
        fontWeight: 600,
        background: true,
        getBackgroundColor: [14, 17, 22, 185],
        backgroundPadding: [4, 2],
        updateTriggers: {
          getPosition: [layerMode],
          getText: [features],
        },
      })
    );

    overlayRef.current.setProps({ layers: layers as never[] });
  }, [features, layerMode, selectedZoneSlug, showHeatmap, onSelectZone]);

  const handleResetView = () => {
    if (!mapRef.current) return;
    mapRef.current.flyTo({
      center: HYDERABAD_CENTER,
      zoom: DEFAULT_ZOOM,
      pitch: DEFAULT_PITCH,
      bearing: DEFAULT_BEARING,
      duration: 650,
    });
  };

  const activeLayerMeta = MAP_LAYER_OPTIONS.find((m) => m.id === layerMode) || MAP_LAYER_OPTIONS[0];

  return (
    <div
      className={`relative w-full overflow-hidden rounded border border-[#252C38] bg-[#0E1116] ${heightClass}`}
    >
      <div ref={containerRef} className="h-full w-full" />

      {/* Top-left floating legend & disclaimer badge */}
      <div className="pointer-events-none absolute left-3 top-3 z-10 max-w-xs rounded border border-[#252C38] bg-[#0E1116]/90 px-3 py-2 text-[11px] text-[#F4F1EA]">
        <div className="flex items-center gap-2">
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: activeLayerMeta.color }}
          />
          <span className="font-display font-semibold">{activeLayerMeta.label}</span>
          <span className="ml-auto font-mono-num text-[10px] text-[#94A0B3]">
            {features.length} anchors
          </span>
        </div>
        <p className="mt-1 text-[10px] leading-snug text-[#94A0B3]">
          3D columns show normalized index [0–1] at locality anchors (not polygon boundaries).
        </p>
      </div>

      {/* Bottom-right reset camera button */}
      {interactive && (
        <button
          type="button"
          onClick={handleResetView}
          className="absolute bottom-8 right-3 z-10 inline-flex items-center gap-1.5 rounded border border-[#252C38] bg-[#0E1116]/90 px-2.5 py-1.5 text-xs font-medium text-[#F4F1EA] transition hover:border-[#D95D24] hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset View
        </button>
      )}

      {/* Compact risk color scale bar */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded border border-[#252C38] bg-[#0E1116]/90 px-2.5 py-1.5 text-[10px] text-[#CBD5E1]">
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#15803D]" /> Low
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#D97706]" /> Moderate
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#D95D24]" /> High
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="h-2 w-2 rounded-full bg-[#B91C1C]" /> Critical
        </span>
      </div>

      {/* Hover tooltip */}
      {hoverInfo && (
        <div
          className="pointer-events-none absolute z-20 w-52 rounded border border-[#252C38] bg-[#0E1116]/95 p-2.5 text-xs text-[#F4F1EA] shadow-lg"
          style={{
            left: Math.min(hoverInfo.x + 12, (containerRef.current?.clientWidth || 500) - 220),
            top: Math.max(hoverInfo.y - 12, 12),
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="font-display font-semibold">{hoverInfo.feature.properties.zone}</span>
            <span className="font-mono-num text-[11px] text-[#94A0B3]">
              #{hoverInfo.feature.properties.scenario_rank}
            </span>
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1 border-t border-[#252C38] pt-1.5 font-mono-num text-[11px]">
            <span className="text-[#94A0B3]">{activeLayerMeta.label}:</span>
            <span className="text-right font-medium text-white">
              {getMetricValue(hoverInfo.feature, layerMode).toFixed(3)}
            </span>
            <span className="text-[#94A0B3]">Scenario Temp:</span>
            <span className="text-right text-[#FDBA74]">
              {hoverInfo.feature.properties.effective_temp_c.toFixed(1)}°C
            </span>
            <span className="text-[#94A0B3]">Risk Score:</span>
            <span className="text-right">
              {hoverInfo.feature.properties.risk_score.toFixed(3)}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
