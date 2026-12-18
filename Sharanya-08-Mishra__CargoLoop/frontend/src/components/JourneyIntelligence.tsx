import { useState, useEffect } from 'react';
import {
  Route,
  Layers,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Truck,
  ArrowRight,
  Zap,
  Info,
  CloudSun,
} from 'lucide-react';
import { api } from '../api';

export default function JourneyIntelligence() {
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number>(1);
  const [intel, setIntel] = useState<any>(null);
  const [weather, setWeather] = useState<any>(null);
  const [simResult, setSimResult] = useState<any>(null);
  const [simLoading, setSimLoading] = useState(false);
  const [reserveMsg, setReserveMsg] = useState<string | null>(null);
  const [reserveErr, setReserveErr] = useState<string | null>(null);

  const loadVehicles = async () => {
    const list = await api.getVehicles();
    setVehicles(list);
    if (list.length > 0 && !list.some((v: any) => v.vehicle_id === selectedVehicleId)) {
      setSelectedVehicleId(list[0].vehicle_id);
    }
  };

  const loadIntel = async (vehId: number) => {
    try {
      const data = await api.getJourneyIntelligence(vehId);
      setIntel(data);
      if (data?.vehicle?.destinationCity) {
        api.getWeather(data.vehicle.destinationCity).then(setWeather).catch(() => setWeather(null));
      }
    } catch {
      setIntel(null);
    }
  };

  useEffect(() => {
    loadVehicles();
  }, []);

  useEffect(() => {
    if (!selectedVehicleId) return;
    setSimResult(null);
    setReserveMsg(null);
    setReserveErr(null);
    loadIntel(selectedVehicleId);
  }, [selectedVehicleId]);

  const handleReservePooled = async (s: any) => {
    if (!intel) return;
    setReserveMsg(null);
    setReserveErr(null);
    try {
      const res = await api.createBooking({
        shipmentId: s.shipmentId,
        vehicleId: intel.vehicle.id,
        routeId: intel.vehicle.id,
        matchScore: 92,
        agreedCostInr: s.revenueInr,
        detourKm: s.detourKm,
        savingsInr: Math.max(800, Math.round(s.revenueInr * 0.22)),
        co2SavedKg: Math.round(intel.vehicle.distanceKm * 0.26 * 10) / 10,
      });
      setReserveMsg(`Reserved ${s.trackingCode} onto ${intel.vehicle.code}. ${res.message}`);
      await loadIntel(selectedVehicleId);
      await loadVehicles();
    } catch (err: any) {
      setReserveErr(err.message);
    }
  };

  const runSimulation = async (
    scenario:
      | 'VEHICLE_BREAKDOWN'
      | 'HIGHWAY_CLOSURE'
      | 'SHIPMENT_CANCELLATION'
      | 'UNEXPECTED_DEMAND'
      | 'DELAYED_PICKUP'
  ) => {
    setSimLoading(true);
    try {
      const res = await api.simulateDisruption({ vehicleId: selectedVehicleId, scenario });
      setSimResult(res);
    } finally {
      setSimLoading(false);
    }
  };

  const baseUsedKg = intel ? intel.vehicle.maxWeightKg - intel.vehicle.availableWeightKg : 0;
  const basePct = intel ? Math.round((baseUsedKg / intel.vehicle.maxWeightKg) * 100) : 0;

  return (
    <div className="space-y-6">
      {/* Header & Vehicle Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202622]">Journey Intelligence</h1>
          <details className="text-[11px] text-[#5A635D] mt-1">
            <summary className="cursor-pointer hover:text-[#173F35] inline-flex items-center gap-1">
              <Info className="w-3 h-3 text-[#173F35]" /> View calculation details
            </summary>
            <p className="mt-1">
              Rule-based corridor, time-window, and profitability engine (diesel ₹92/L, 4.2 km/L, ₹450 handling) on live SQLite data.
            </p>
          </details>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {weather && weather.source === 'OPEN_METEO_LIVE' && (
            <span
              className={`px-2.5 py-1.5 rounded-[6px] border text-[11px] font-mono inline-flex items-center gap-1.5 ${
                weather.disruptionRisk === 'high'
                  ? 'bg-[#FEF2F2] border-red-200 text-[#B91C1C]'
                  : 'bg-white border-[#E3E1D8] text-[#5A635D]'
              }`}
              title={`Open-Meteo live weather for ${weather.city}`}
            >
              <CloudSun className="w-3.5 h-3.5 text-[#173F35]" />
              {weather.city}: {weather.temperatureC}°C · {weather.advisory}
            </span>
          )}
          <label className="text-xs font-medium text-[#5A635D]">Vehicle:</label>
          <select
            value={selectedVehicleId}
            onChange={(e) => setSelectedVehicleId(Number(e.target.value))}
            className="px-3 py-2 rounded-[8px] border border-[#E3E1D8] bg-white font-mono text-xs font-semibold text-[#202622]"
          >
            {vehicles.map((v) => (
              <option key={v.vehicle_id} value={v.vehicle_id}>
                {v.code} ({v.origin_city} → {v.destination_city})
              </option>
            ))}
          </select>
        </div>
      </div>

      {reserveMsg && (
        <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-[#173F35] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {reserveMsg}
        </div>
      )}
      {reserveErr && (
        <div className="p-3.5 rounded-[8px] bg-[#FEF2F2] border border-red-200 text-[#B91C1C] text-xs font-medium flex items-center gap-2">
          <XCircle className="w-4 h-4 shrink-0" />
          {reserveErr}
        </div>
      )}

      {intel && (
        <>
          {/* Original vs. Optimized Journey Comparison */}
          <div className="grid lg:grid-cols-2 gap-4">
            <div className="cl-surface p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#5A635D] font-semibold">
                  Original Journey (Reactive)
                </span>
                <span className="font-mono text-xs text-[#D77B55] font-semibold">
                  {intel.pooling.currentUtilizationPct}% utilized
                </span>
              </div>
              <div className="font-display font-bold text-base text-[#202622]">
                {intel.vehicle.originCity} → {intel.vehicle.destinationCity} ({intel.vehicle.distanceKm} km)
              </div>
              <p className="text-xs text-[#5A635D]">
                Returns empty or waits reactively after unloading at {intel.vehicle.destinationCity}.{' '}
                <strong className="text-[#202622]">{intel.vehicle.availableWeightKg} kg</strong> spare capacity remains unused.
              </p>
            </div>

            <div className="cl-surface p-5 border-[#173F35] bg-[#EDF2E8]/40 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#173F35] font-semibold">
                  Optimized Journey Plan (Predictive)
                </span>
                <span className="font-mono text-xs text-[#173F35] font-semibold">
                  {intel.pooling.projectedUtilizationPct}% utilized (+{intel.pooling.pooledWeightAddedKg} kg)
                </span>
              </div>
              <div className="font-display font-bold text-base text-[#202622]">
                {intel.vehicle.originCity} → {intel.vehicle.destinationCity} → {intel.vehicle.originCity}
              </div>
              <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs font-mono text-[#173F35]">
                <span>Net Profit: +₹{intel.pooling.totalNetProfitInr.toLocaleString()}</span>
                <span>Empty-km Avoided: {intel.pooling.emptyKmAvoided} km</span>
                <span>CO₂ Saved: {intel.pooling.co2SavedKg} kg</span>
              </div>
            </div>
          </div>

          {/* Visual Multi-Business Cargo Allocation Breakdown */}
          <div className="cl-surface p-5 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#202622]">
                Visual Multi-Business Capacity Allocation ({intel.vehicle.code} · {intel.vehicle.maxWeightKg} kg max)
              </span>
              <span className="font-mono text-[#5A635D]">
                {intel.pooling.pooledCount} pooled business load(s)
              </span>
            </div>

            <div className="w-full h-8 bg-[#F0EFE9] rounded-[6px] overflow-hidden flex border border-[#E3E1D8]">
              {basePct > 0 && (
                <div
                  className="h-full bg-[#202622] text-white font-mono text-[10px] flex items-center justify-center truncate px-2"
                  style={{ width: `${basePct}%` }}
                  title={`Existing Base Load: ${baseUsedKg} kg`}
                >
                  Base ({baseUsedKg} kg)
                </div>
              )}
              {intel.pooling.shipments.map((s: any, idx: number) => {
                const pct = Math.max(8, Math.round((s.weightKg / intel.vehicle.maxWeightKg) * 100));
                const bg = idx % 2 === 0 ? '#173F35' : '#D77B55';
                return (
                  <div
                    key={s.shipmentId}
                    className="h-full text-white font-mono text-[10px] flex items-center justify-center truncate px-2 border-l border-white/30"
                    style={{ width: `${pct}%`, backgroundColor: bg }}
                    title={`${s.trackingCode}: ${s.weightKg} kg`}
                  >
                    {s.trackingCode} ({s.weightKg} kg)
                  </div>
                );
              })}
            </div>
          </div>

          {/* Multi-Business Cargo Pooling & One-Click Reserve */}
          <div className="cl-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E3E1D8] bg-[#FAFAF7] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#202622]">
                <Layers className="w-4 h-4 text-[#173F35]" />
                Predictive Return & Multi-Business Pool ({intel.pooling.pooledCount} recommended)
              </div>
              <span className="font-mono text-[11px] text-[#173F35]">COMPATIBILITY VERIFIED</span>
            </div>

            {intel.pooling.shipments.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E3E1D8] text-[#5A635D] bg-[#FAFAF7]">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Shipment</th>
                      <th className="py-2.5 px-4 font-semibold">Business</th>
                      <th className="py-2.5 px-4 font-semibold">Leg</th>
                      <th className="py-2.5 px-4 font-semibold">Load & Type</th>
                      <th className="py-2.5 px-4 font-semibold">Net Profit</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E3E1D8]">
                    {intel.pooling.shipments.map((s: any) => (
                      <tr key={s.shipmentId} className="hover:bg-[#FAFAF7]">
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-[#202622]">{s.trackingCode}</div>
                          <div className="text-[#5A635D]">{s.title}</div>
                        </td>
                        <td className="py-3 px-4 text-[#202622]">{s.businessName}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35] font-medium">
                            {s.leg}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[#202622]">
                          {s.weightKg} kg · {s.cargoType}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-[#173F35]">
                          +₹{s.netProfitInr.toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => handleReservePooled(s)}
                            className="cl-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1"
                          >
                            Reserve Load <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="p-5 text-xs text-[#5A635D]">
                No pending shipments currently meet both profitability and compatibility thresholds for {intel.vehicle.code}.
              </div>
            )}
          </div>

          {/* Dynamic Multi-Stop Profitability Audit */}
          <div className="cl-surface overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E3E1D8] bg-[#FAFAF7] flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#202622]">
                <Route className="w-4 h-4 text-[#173F35]" />
                Multi-Stop Profitability & Compatibility Audit
              </div>
              <span className="font-mono text-[11px] text-[#5A635D]">
                PROFIT = REVENUE − (DIESEL + HANDLING)
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#E3E1D8] text-[#5A635D] bg-[#FAFAF7]">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Candidate</th>
                    <th className="py-2.5 px-4 font-semibold">Detour</th>
                    <th className="py-2.5 px-4 font-semibold">Extra Fuel</th>
                    <th className="py-2.5 px-4 font-semibold">Revenue</th>
                    <th className="py-2.5 px-4 font-semibold">Net Profit</th>
                    <th className="py-2.5 px-4 font-semibold">Decision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E3E1D8]">
                  {intel.profitabilityAnalysis.map((row: any) => (
                    <tr key={row.shipmentId} className="hover:bg-[#FAFAF7]">
                      <td className="py-3 px-4">
                        <div className="font-mono font-medium text-[#202622]">{row.trackingCode}</div>
                        <div className="text-[11px] text-[#5A635D]">{row.corridor} · {row.cargoType}</div>
                      </td>
                      <td className="py-3 px-4 font-mono">+{row.detourKm} km</td>
                      <td className="py-3 px-4 font-mono text-[#5A635D]">₹{row.fuelCostInr.toLocaleString()}</td>
                      <td className="py-3 px-4 font-mono">₹{row.revenueInr.toLocaleString()}</td>
                      <td className={`py-3 px-4 font-mono font-semibold ${row.netProfitInr >= 800 ? 'text-[#173F35]' : 'text-[#B91C1C]'}`}>
                        ₹{row.netProfitInr.toLocaleString()}
                      </td>
                      <td className="py-3 px-4">
                        {row.decision === 'RECOMMENDED' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35] font-medium">
                            <CheckCircle2 className="w-3 h-3" /> Pooled
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FAF0EB] text-[#D77B55] font-medium">
                            <XCircle className="w-3 h-3" /> {row.decisionReason}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Logistics Digital Twin & Emergency Load Redistribution */}
          <div className="cl-surface p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3E1D8] pb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-wider text-[#D77B55] font-semibold">
                  LOGISTICS DIGITAL TWIN
                </div>
                <h2 className="font-display font-bold text-base text-[#202622]">
                  Disruption Simulation & Emergency Load Redistribution
                </h2>
                <p className="text-xs text-[#5A635D]">
                  Simulate a truck breakdown or highway closure on {intel.vehicle.code} to evaluate backup fleet redistribution.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={simLoading}
                  onClick={() => runSimulation('VEHICLE_BREAKDOWN')}
                  className="px-3 py-1.5 rounded-[6px] bg-[#D77B55] text-white text-xs font-semibold hover:opacity-90 transition inline-flex items-center gap-1"
                >
                  <Zap className="w-3.5 h-3.5" /> Breakdown
                </button>
                <button
                  disabled={simLoading}
                  onClick={() => runSimulation('HIGHWAY_CLOSURE')}
                  className="cl-btn-secondary px-3 py-1.5 text-xs"
                >
                  Highway Closure
                </button>
                <button
                  disabled={simLoading}
                  onClick={() => runSimulation('SHIPMENT_CANCELLATION')}
                  className="cl-btn-secondary px-3 py-1.5 text-xs"
                >
                  Cancellation
                </button>
                <button
                  disabled={simLoading}
                  onClick={() => runSimulation('UNEXPECTED_DEMAND')}
                  className="cl-btn-secondary px-3 py-1.5 text-xs"
                >
                  Surge Demand
                </button>
                <button
                  disabled={simLoading}
                  onClick={() => runSimulation('DELAYED_PICKUP')}
                  className="cl-btn-secondary px-3 py-1.5 text-xs"
                >
                  Delayed Pickup
                </button>
              </div>
            </div>

            {simResult && (
              <div className="space-y-4">
                <div className="p-4 rounded-[8px] bg-[#FAF0EB] border border-[#D77B55]/40 text-xs text-[#202622] flex items-start justify-between gap-2">
                  <div>
                    <strong>Isolated Simulation ({simResult.scenario.replaceAll('_', ' ')}): </strong>
                    {simResult.summary}
                  </div>
                  <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white border border-[#E3E1D8] shrink-0">
                    NO DB MUTATION
                  </span>
                </div>

                {simResult.comparison && (
                  <div className="grid sm:grid-cols-2 gap-3 text-xs">
                    <div className="p-3.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
                      <div className="font-mono text-[10px] uppercase text-[#5A635D]">Original Journey</div>
                      <div className="font-mono mt-1 text-[#202622]">
                        {simResult.comparison.original.distanceKm} km · ₹{simResult.comparison.original.costInr} · {simResult.comparison.original.delayMins}m delay · {simResult.comparison.original.utilizationPct}% util
                      </div>
                    </div>
                    <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8]">
                      <div className="font-mono text-[10px] uppercase text-[#173F35]">Revised Digital Twin Plan</div>
                      <div className="font-mono mt-1 text-[#173F35] font-semibold">
                        {simResult.comparison.revised.distanceKm} km · ₹{simResult.comparison.revised.costInr} · +{simResult.comparison.revised.delayMins}m delay · {simResult.comparison.revised.utilizationPct}% util
                      </div>
                    </div>
                  </div>
                )}

                {simResult.redistributions?.length > 0 && (
                  <div className="overflow-x-auto border border-[#E3E1D8] rounded-[8px]">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAFAF7] border-b border-[#E3E1D8] text-[#5A635D]">
                        <tr>
                          <th className="py-2.5 px-4 font-semibold">Affected Shipment</th>
                          <th className="py-2.5 px-4 font-semibold">Weight</th>
                          <th className="py-2.5 px-4 font-semibold">Backup Vehicle</th>
                          <th className="py-2.5 px-4 font-semibold">Transfer Distance</th>
                          <th className="py-2.5 px-4 font-semibold">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E3E1D8]">
                        {simResult.redistributions.map((r: any, i: number) => (
                          <tr key={i}>
                            <td className="py-2.5 px-4">
                              <div className="font-mono font-semibold text-[#202622]">{r.trackingCode}</div>
                              <div className="text-[11px] text-[#5A635D]">{r.title}</div>
                            </td>
                            <td className="py-2.5 px-4 font-mono">{r.weightKg} kg</td>
                            <td className="py-2.5 px-4 font-mono font-semibold text-[#173F35]">
                              <span className="inline-flex items-center gap-1">
                                <Truck className="w-3.5 h-3.5" /> {r.reassignedTo}
                              </span>
                            </td>
                            <td className="py-2.5 px-4 font-mono">
                              {r.distanceToTransferKm !== undefined ? `${r.distanceToTransferKm} km` : '—'}
                            </td>
                            <td className="py-2.5 px-4">
                              <span className="px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35] font-mono text-[10px]">
                                {r.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                <div className="space-y-1.5 text-xs">
                  <div className="font-mono text-[10px] uppercase text-[#5A635D]">Automated Notifications</div>
                  {simResult.notifications.map((n: string, idx: number) => (
                    <div key={idx} className="text-[#202622] flex items-center gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#173F35] shrink-0" />
                      <span>{n}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
