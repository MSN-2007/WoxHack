import { useState, useEffect } from 'react';
import { ArrowRight, Plus, X, CheckCircle2, ShieldAlert } from 'lucide-react';
import { api, CITIES } from '../api';

const REVERSE_CATEGORIES = [
  'E-commerce Product Returns',
  'Reusable Packaging',
  'Empty Containers',
  'Pallets',
  'Recyclable Cardboard',
  'Recyclable Plastic',
  'Authorized Industrial Recycling',
];

export default function ReverseLogisticsView({ onGoToShipper }: { onGoToShipper: () => void }) {
  const [data, setData] = useState<{ shipments: any[]; returningVehicles: any[] }>({
    shipments: [],
    returningVehicles: [],
  });
  const [showForm, setShowForm] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: '',
    reverse_category: REVERSE_CATEGORIES[0],
    pickup_city: 'Bengaluru',
    destination_city: 'Hyderabad',
    total_weight_kg: '450',
    total_volume_m3: '2.5',
    nonHazardousConfirmed: true,
  });

  const load = () => api.getReverseLogistics().then(setData);

  useEffect(() => {
    load();
  }, []);

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.nonHazardousConfirmed) return;
    setMsg(null);
    const cargoType = form.reverse_category.toLowerCase().includes('recycl')
      ? 'recyclables'
      : form.reverse_category.toLowerCase().includes('return')
      ? 'returns'
      : 'packaging';
    const res = await api.createShipment({
      title: form.title || `${form.reverse_category} Batch`,
      cargo_type: cargoType,
      is_reverse_logistics: true,
      reverse_category: form.reverse_category,
      pickup_city: form.pickup_city,
      destination_city: form.destination_city,
      total_weight_kg: Number(form.total_weight_kg),
      total_volume_m3: Number(form.total_volume_m3),
    });
    setMsg(`Reverse request ${res.tracking_code} posted to the marketplace & Journey Intelligence Engine.`);
    setForm((f) => ({ ...f, title: '' }));
    setShowForm(false);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-[#202622]">Reverse Logistics</h1>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowForm((v) => !v)}
            className="cl-btn-primary px-4 py-2 text-xs inline-flex items-center gap-1.5"
          >
            {showForm ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
            {showForm ? 'Close' : 'Post Reverse Request'}
          </button>
          <button
            onClick={onGoToShipper}
            className="cl-btn-secondary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
          >
            Match Now <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {msg && (
        <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-[#173F35] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}

      {showForm && (
        <div className="cl-surface p-6 space-y-4">
          <h2 className="font-display font-bold text-base text-[#202622]">
            Post Reverse Logistics Request
          </h2>
          <form onSubmit={handleRegister} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#5A635D] mb-1">Material / Return Category</label>
              <select
                value={form.reverse_category}
                onChange={(e) => setForm({ ...form, reverse_category: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
              >
                {REVERSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block font-medium text-[#5A635D] mb-1">Description</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., 60 collapsed reusable plastic pallets"
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8]"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5A635D] mb-1">Pickup City</label>
              <select
                value={form.pickup_city}
                onChange={(e) => setForm({ ...form, pickup_city: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
              >
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#5A635D] mb-1">Destination City</label>
              <select
                value={form.destination_city}
                onChange={(e) => setForm({ ...form, destination_city: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
              >
                {CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block font-medium text-[#5A635D] mb-1">Weight (kg)</label>
              <input
                type="number"
                required
                min={1}
                value={form.total_weight_kg}
                onChange={(e) => setForm({ ...form, total_weight_kg: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] font-mono"
              />
            </div>
            <div>
              <label className="block font-medium text-[#5A635D] mb-1">Volume (m³)</label>
              <input
                type="number"
                step="0.1"
                required
                min={0.1}
                value={form.total_volume_m3}
                onChange={(e) => setForm({ ...form, total_volume_m3: e.target.value })}
                className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] font-mono"
              />
            </div>

            <div className="sm:col-span-2 lg:col-span-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-[#E3E1D8]">
              <label className="flex items-center gap-2 text-[#5A635D]">
                <input
                  type="checkbox"
                  required
                  checked={form.nonHazardousConfirmed}
                  onChange={(e) => setForm({ ...form, nonHazardousConfirmed: e.target.checked })}
                />
                <span className="flex items-center gap-1">
                  <ShieldAlert className="w-3.5 h-3.5 text-[#D77B55]" />
                  Confirm non-hazardous / authorized material only (regulated hazardous waste restricted).
                </span>
              </label>
              <button type="submit" className="cl-btn-primary px-5 py-2 text-xs">
                Publish to Marketplace
              </button>
            </div>
          </form>
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        <div className="cl-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E3E1D8] bg-[#FAFAF7] text-xs font-semibold text-[#202622]">
            Active Reverse Requests ({data.shipments.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E3E1D8] text-[#5A635D] bg-[#FAFAF7]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Category & Title</th>
                  <th className="py-2.5 px-4 font-semibold">Corridor</th>
                  <th className="py-2.5 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E1D8]">
                {data.shipments.map((s) => (
                  <tr key={s.id} className="hover:bg-[#FAFAF7]">
                    <td className="py-3 px-4">
                      <div className="font-mono text-[10px] text-[#173F35] uppercase">
                        {s.reverse_category || 'Reverse'}
                      </div>
                      <div className="font-medium text-[#202622]">{s.title}</div>
                    </td>
                    <td className="py-3 px-4 text-[#5A635D]">
                      {s.pickup_city} → {s.destination_city}
                      <div className="font-mono text-[11px]">{s.total_weight_kg} kg</div>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {s.vehicle_code ? (
                        <span className="px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35]">{s.vehicle_code}</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded bg-[#FAF0EB] text-[#D77B55]">Open</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="cl-surface overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#E3E1D8] bg-[#FAFAF7] text-xs font-semibold text-[#202622]">
            Compatible Returning Vehicles ({data.returningVehicles.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E3E1D8] text-[#5A635D] bg-[#FAFAF7]">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Vehicle</th>
                  <th className="py-2.5 px-4 font-semibold">Return Corridor</th>
                  <th className="py-2.5 px-4 font-semibold">Available</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E3E1D8]">
                {data.returningVehicles.map((v) => (
                  <tr key={v.id} className="hover:bg-[#FAFAF7]">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-[#202622]">{v.code}</div>
                      <div className="text-[11px] text-[#5A635D]">{v.transporter_name}</div>
                    </td>
                    <td className="py-3 px-4 text-[#202622]">
                      {v.origin_city} → {v.destination_city}
                      <div className="text-[11px] text-[#173F35]">18% return discount</div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[#202622]">{v.available_weight_kg} kg</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
