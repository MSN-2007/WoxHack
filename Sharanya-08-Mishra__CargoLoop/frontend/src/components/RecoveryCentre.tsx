import { useState, useEffect } from 'react';
import { Search, MapPin, UserCheck, Truck, CheckCircle2 } from 'lucide-react';
import { api, CITIES } from '../api';

export default function RecoveryCentre({ onRefreshAll }: { onRefreshAll?: () => void }) {
  const [cases, setCases] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [reportCode, setReportCode] = useState('');
  const [reportNotes, setReportNotes] = useState('');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const [keywords, setKeywords] = useState('Pelican thermal calibration');
  const [destFilter, setDestFilter] = useState('Pune');
  const [approxWeight, setApproxWeight] = useState('18');
  const [matchResult, setMatchResult] = useState<any>(null);

  const loadData = async () => {
    const [c, v] = await Promise.all([api.getRecoveryCases(), api.getVehicles()]);
    setCases(c);
    setVehicles(v);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);
    const res = await api.reportMissing({
      packageCode: reportCode,
      reportedBy: 'Operations Desk',
      notes: reportNotes,
    });
    setStatusMsg(res.message);
    setReportCode('');
    setReportNotes('');
    await loadData();
    onRefreshAll?.();
  };

  const handleUnidentifiedMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await api.matchUnidentified({
      keywords,
      destinationCity: destFilter,
      approxWeightKg: approxWeight ? Number(approxWeight) : undefined,
    });
    setMatchResult(res);
  };

  const handleAssignRecovery = async (caseId: number, vehicleId: number) => {
    await api.updateRecoveryCase(caseId, {
      status: 'recovery_dispatched',
      matchedVehicleId: vehicleId,
      recoveryNotes: 'Compatible recovery vehicle assigned from Cargo Recovery Centre.',
    });
    await loadData();
    onRefreshAll?.();
  };

  const handleMarkRecovered = async (caseId: number) => {
    await api.updateRecoveryCase(caseId, {
      status: 'recovered',
      recoveryNotes: 'Package recovered and returned to active custody.',
    });
    await loadData();
    onRefreshAll?.();
  };

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-[#202622]">Cargo Recovery</h1>

      {statusMsg && (
        <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-[#173F35] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" />
          {statusMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-5">
          <div className="cl-surface p-5 space-y-3">
            <h2 className="font-display font-bold text-sm text-[#202622]">Report Missing Package</h2>
            <form onSubmit={handleReport} className="space-y-3 text-xs">
              <input
                required
                value={reportCode}
                onChange={(e) => setReportCode(e.target.value)}
                placeholder="Package ID (e.g., EM-PKG-0043)"
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] font-mono"
              />
              <textarea
                rows={2}
                value={reportNotes}
                onChange={(e) => setReportNotes(e.target.value)}
                placeholder="Last seen details or missed checkpoint..."
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8]"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-[6px] bg-[#D77B55] text-white font-semibold hover:opacity-90 transition"
              >
                Open Recovery Investigation
              </button>
            </form>
          </div>

          <div className="cl-surface p-5 space-y-3">
            <h2 className="font-display font-bold text-sm text-[#202622]">
              Unidentified Package Matcher
            </h2>
            <p className="text-[11px] text-[#5A635D]">
              Transparent <strong>metadata-based matching</strong> (keywords, destination, weight) against active missing records.
            </p>
            <form onSubmit={handleUnidentifiedMatch} className="space-y-2.5 text-xs">
              <input
                value={keywords}
                onChange={(e) => setKeywords(e.target.value)}
                placeholder="Keywords (e.g., Pelican, thermal)"
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8]"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={destFilter}
                  onChange={(e) => setDestFilter(e.target.value)}
                  className="px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
                >
                  <option value="">Any Destination</option>
                  {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <input
                  type="number"
                  value={approxWeight}
                  onChange={(e) => setApproxWeight(e.target.value)}
                  placeholder="Approx weight (kg)"
                  className="px-3 py-2 rounded-[6px] border border-[#E3E1D8] font-mono"
                />
              </div>
              <button type="submit" className="cl-btn-primary w-full py-2 text-xs inline-flex items-center justify-center gap-1.5">
                <Search className="w-3.5 h-3.5" /> Match Missing Records
              </button>
            </form>

            {matchResult && (
              <div className="pt-2 space-y-2">
                <div className="font-mono text-[10px] text-[#5A635D] uppercase">{matchResult.method}</div>
                {matchResult.candidates.map((c: any) => (
                  <div key={c.packageCode} className="p-3 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-xs space-y-1">
                    <div className="flex justify-between font-semibold text-[#202622]">
                      <span className="font-mono">{c.packageCode}</span>
                      <span className="font-mono text-[#173F35]">{c.confidenceScore}% match</span>
                    </div>
                    <div className="text-[#202622]">{c.productName}</div>
                    <div className="text-[11px] text-[#5A635D]">{c.matchedFields.join(' · ')}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-7 cl-surface p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E3E1D8] pb-3">
            <h2 className="font-display font-bold text-base text-[#202622]">
              Active Investigations ({cases.length})
            </h2>
          </div>

          <div className="space-y-4">
            {cases.map((rc) => (
              <div key={rc.id} className="p-4 rounded-[8px] border border-[#E3E1D8] bg-[#FAFAF7] space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-sm text-[#202622]">{rc.package_code}</span>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded ${
                          rc.status === 'recovered'
                            ? 'bg-[#EDF2E8] text-[#173F35]'
                            : 'bg-[#FAF0EB] text-[#D77B55]'
                        }`}
                      >
                        {rc.status.replaceAll('_', ' ')}
                      </span>
                    </div>
                    <div className="font-semibold text-sm text-[#202622] mt-0.5">{rc.product_name}</div>
                  </div>
                  <span className="font-mono text-xs text-[#5A635D]">{rc.weight_kg} kg → {rc.destination_city}</span>
                </div>

                <div className="grid sm:grid-cols-3 gap-2 text-xs">
                  <div className="bg-white p-2.5 rounded-[6px] border border-[#E3E1D8]">
                    <div className="text-[#5A635D] flex items-center gap-1"><MapPin className="w-3 h-3" /> Last Verified</div>
                    <div className="font-medium text-[#202622] mt-0.5">{rc.last_verified_location}</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-[6px] border border-[#E3E1D8]">
                    <div className="text-[#5A635D] flex items-center gap-1"><UserCheck className="w-3 h-3" /> Last Handler</div>
                    <div className="font-medium text-[#202622] mt-0.5">{rc.last_handler}</div>
                  </div>
                  <div className="bg-white p-2.5 rounded-[6px] border border-[#E3E1D8]">
                    <div className="text-[#5A635D] flex items-center gap-1"><Truck className="w-3 h-3" /> Last Vehicle</div>
                    <div className="font-mono font-medium text-[#202622] mt-0.5">{rc.last_vehicle_code || 'N/A'}</div>
                  </div>
                </div>

                <p className="text-xs text-[#5A635D]">{rc.recovery_notes}</p>

                {rc.status !== 'recovered' && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <select
                      onChange={(e) => {
                        if (e.target.value) handleAssignRecovery(rc.id, Number(e.target.value));
                      }}
                      defaultValue=""
                      className="px-3 py-1.5 rounded-[6px] border border-[#E3E1D8] bg-white text-xs"
                    >
                      <option value="" disabled>
                        {rc.matched_vehicle_code ? `Assigned: ${rc.matched_vehicle_code}` : 'Assign Recovery Vehicle...'}
                      </option>
                      {vehicles.map((v) => (
                        <option key={v.vehicle_id} value={v.vehicle_id}>
                          {v.code} ({v.origin_city} → {v.destination_city})
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() => handleMarkRecovered(rc.id)}
                      className="cl-btn-primary px-3 py-1.5 text-xs"
                    >
                      Mark Recovered
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
