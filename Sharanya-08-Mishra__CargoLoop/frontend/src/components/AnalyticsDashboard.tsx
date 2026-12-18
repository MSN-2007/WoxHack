import { useState, useEffect } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { api } from '../api';

export default function AnalyticsDashboard({ refreshKey }: { refreshKey?: number }) {
  const [overview, setOverview] = useState<any>(null);
  const [incidents, setIncidents] = useState<any[]>([]);

  const load = async () => {
    const [ov, inc] = await Promise.all([api.getOverview(), api.getIncidents()]);
    setOverview(ov);
    setIncidents(inc);
  };

  useEffect(() => {
    load();
  }, [refreshKey]);

  const handleResolve = async (id: number) => {
    await api.updateIncident(id, 'resolved');
    await load();
  };

  if (!overview) {
    return <div className="p-8 text-center text-xs text-[#5A635D]">Loading live metrics...</div>;
  }

  const m = overview.metrics;

  const kpis = [
    { label: 'Avg Fleet Utilization', value: `${m.avgCargoUtilizationPct}%`, tone: 'text-[#173F35]' },
    { label: 'Empty Journeys Avoided', value: m.emptyJourneysAvoided, tone: 'text-[#202622]' },
    { label: 'Est. Cost Savings', value: `₹${m.estimatedSavingsInr.toLocaleString()}`, tone: 'text-[#173F35]' },
    { label: 'Est. CO₂ Avoided', value: `${m.estimatedCo2SavedKg} kg`, tone: 'text-[#173F35]' },
    { label: 'Est. Fuel Saved', value: `${m.estimatedFuelSavedLiters} L`, tone: 'text-[#202622]' },
    { label: 'Misrouting Blocked', value: m.misroutingPrevented, tone: 'text-[#D77B55]' },
    { label: 'Packages Delivered', value: `${m.deliveredPackages}/${m.totalPackages}`, tone: 'text-[#202622]' },
    { label: 'Missing / Recovered', value: `${m.missingPackages} / ${m.recoveredPackages}`, tone: 'text-[#B91C1C]' },
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-[#202622]">Analytics & Sustainability</h1>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="cl-surface p-4">
            <div className="text-xs text-[#5A635D]">{k.label}</div>
            <div className={`font-mono text-2xl font-semibold mt-1.5 ${k.tone}`}>{k.value}</div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 cl-surface p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[#202622]">
              Corridor Capacity Utilization (%)
            </h2>
            <span className="font-mono text-[11px] text-[#5A635D]">LIVE FLEET</span>
          </div>

          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={overview.corridorBreakdown} margin={{ top: 8, right: 16, left: -12, bottom: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E3E1D8" />
                <XAxis dataKey="corridor" tick={{ fontSize: 11, fill: '#5A635D' }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#5A635D' }} />
                <Tooltip />
                <Bar dataKey="utilizationPct" name="Utilization %" fill="#173F35" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="p-3.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8] text-[11px] text-[#5A635D]">
            <strong className="text-[#202622]">Calculation Assumptions: </strong>
            CO₂ avoided = {overview.assumptions.co2PerKmConsolidatedKg} kg/km consolidated ·
            Fuel saved = CO₂ ÷ {overview.assumptions.dieselEmissionFactorKgPerLiter} kg/L ·
            Baseline freight = ₹{overview.assumptions.standaloneFreightRateInrPerKg}/kg.
          </div>
        </div>

        <div className="lg:col-span-5 cl-surface p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-[#202622]">
            Security & Incident Log ({incidents.length})
          </h2>
          <div className="divide-y divide-[#E3E1D8] max-h-80 overflow-y-auto">
            {incidents.map((inc) => (
              <div key={inc.id} className="py-3 text-xs space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-[#B91C1C]">
                    {inc.incident_type.replaceAll('_', ' ')}
                  </span>
                  <span className="font-mono text-[11px] text-[#5A635D]">{inc.package_code}</span>
                </div>
                <p className="text-[#202622]">{inc.description}</p>
                {inc.status === 'open' ? (
                  <button
                    onClick={() => handleResolve(inc.id)}
                    className="text-[11px] font-semibold text-[#173F35] hover:underline"
                  >
                    Mark Resolved
                  </button>
                ) : (
                  <span className="font-mono text-[10px] text-[#173F35]">RESOLVED</span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
