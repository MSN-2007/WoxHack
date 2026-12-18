import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fetchMapGeoJSON } from "../api/geojson";
import { fetchRiskRankings } from "../api/rankings";
import { fetchHealth, fetchMetadata, fetchRootInfo } from "../api/system";
import { fetchZones } from "../api/zones";
import type {
  GeoJSONResponse,
  HealthResponse,
  MetadataResponse,
  RiskRankingsResponse,
  RootInfoResponse,
  SessionSimulationEntry,
  SimulationResponse,
  ZoneOut,
} from "../types/api";

const SESSION_STORAGE_KEY = "heatafter_session_simulations_v2";

interface HeatAfterContextValue {
  loading: boolean;
  error: string | null;
  backendOnline: boolean;
  rootInfo: RootInfoResponse | null;
  health: HealthResponse | null;
  metadata: MetadataResponse | null;
  zones: ZoneOut[];
  baselineRankings: RiskRankingsResponse | null;
  baselineGeoJSON: GeoJSONResponse | null;
  activeSimulation: SimulationResponse | null;
  sessionHistory: SessionSimulationEntry[];
  setActiveSimulation: (sim: SimulationResponse | null) => void;
  recordSimulation: (sim: SimulationResponse) => void;
  clearActiveSimulation: () => void;
  refreshCoreData: () => Promise<void>;
}

const HeatAfterContext = createContext<HeatAfterContextValue | null>(null);

export const HeatAfterProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [backendOnline, setBackendOnline] = useState(false);
  const [rootInfo, setRootInfo] = useState<RootInfoResponse | null>(null);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [metadata, setMetadata] = useState<MetadataResponse | null>(null);
  const [zones, setZones] = useState<ZoneOut[]>([]);
  const [baselineRankings, setBaselineRankings] = useState<RiskRankingsResponse | null>(null);
  const [baselineGeoJSON, setBaselineGeoJSON] = useState<GeoJSONResponse | null>(null);
  const [activeSimulation, setActiveSimulation] = useState<SimulationResponse | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionSimulationEntry[]>(() => {
    try {
      const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SessionSimulationEntry[]) : [];
    } catch {
      return [];
    }
  });

  const refreshCoreData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [rInfo, hInfo, metaInfo, zoneList, rankings, geojson] = await Promise.all([
        fetchRootInfo(),
        fetchHealth(),
        fetchMetadata(),
        fetchZones(),
        fetchRiskRankings(),
        fetchMapGeoJSON(),
      ]);
      setRootInfo(rInfo);
      setHealth(hInfo);
      setMetadata(metaInfo);
      setZones(zoneList.zones);
      setBaselineRankings(rankings);
      setBaselineGeoJSON(geojson);
      setBackendOnline(hInfo.status === "ok");
    } catch (err) {
      setBackendOnline(false);
      setError(err instanceof Error ? err.message : "Failed to connect to HeatAfter backend.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshCoreData();
  }, [refreshCoreData]);

  const recordSimulation = useCallback((sim: SimulationResponse) => {
    setActiveSimulation(sim);
    const entry: SessionSimulationEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toISOString(),
      run_id: sim.run_id,
      response: sim,
    };
    setSessionHistory((prev) => {
      const next = [entry, ...prev].slice(0, 12);
      try {
        sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage quota errors
      }
      return next;
    });
  }, []);

  const clearActiveSimulation = useCallback(() => {
    setActiveSimulation(null);
  }, []);

  return (
    <HeatAfterContext.Provider
      value={{
        loading,
        error,
        backendOnline,
        rootInfo,
        health,
        metadata,
        zones,
        baselineRankings,
        baselineGeoJSON,
        activeSimulation,
        sessionHistory,
        setActiveSimulation,
        recordSimulation,
        clearActiveSimulation,
        refreshCoreData,
      }}
    >
      {children}
    </HeatAfterContext.Provider>
  );
};

export function useHeatAfter(): HeatAfterContextValue {
  const ctx = useContext(HeatAfterContext);
  if (!ctx) {
    throw new Error("useHeatAfter must be used within HeatAfterProvider");
  }
  return ctx;
}
