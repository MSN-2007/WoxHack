import { useState, useEffect } from 'react';
import {
  Package,
  MapPin,
  Truck,
  KeyRound,
  AlertTriangle,
  CheckCircle2,
  Clock,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../api';

const STEPS = [
  { step: 1, label: 'Order Confirmed' },
  { step: 2, label: 'Picked Up' },
  { step: 3, label: 'Loading Verified' },
  { step: 4, label: 'In Transit' },
  { step: 6, label: 'Out for Delivery' },
  { step: 7, label: 'Delivered' },
];

export default function CustomerDashboard({
  initialPackageCode,
  onTrackOnMap,
  onRefreshAll,
}: {
  initialPackageCode?: string;
  onTrackOnMap: (code: string) => void;
  onRefreshAll?: () => void;
}) {
  const [packages, setPackages] = useState<any[]>([]);
  const [filter, setFilter] = useState<'all' | 'transit' | 'delivered'>('all');
  const [selectedCode, setSelectedCode] = useState<string>(initialPackageCode || '');
  const [detail, setDetail] = useState<any>(null);

  const [otpInput, setOtpInput] = useState('');
  const [conditionNotes, setConditionNotes] = useState('Received in good condition');
  const [damageReported, setDamageReported] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadOrders = async () => {
    const list = await api.getPackages();
    setPackages(list);
    if (list.length > 0 && !selectedCode) {
      setSelectedCode(initialPackageCode || list[0].package_code);
    }
  };

  const loadDetail = async (code: string) => {
    try {
      const d = await api.getPackageDetail(code);
      setDetail(d);
    } catch {
      setDetail(null);
    }
  };

  useEffect(() => {
    loadOrders();
  }, []);

  useEffect(() => {
    if (selectedCode) {
      setFeedback(null);
      loadDetail(selectedCode);
    }
  }, [selectedCode]);

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    try {
      const res = await api.verifyDelivery(selectedCode, {
        otp: otpInput,
        verifiedBy: detail?.package?.receiver_name || 'Customer',
        conditionNotes,
        damageReported,
      });
      setFeedback({ type: 'ok', text: res.message });
      setOtpInput('');
      await loadDetail(selectedCode);
      await loadOrders();
      onRefreshAll?.();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const handleReportMissing = async () => {
    if (!selectedCode) return;
    setFeedback(null);
    try {
      const res = await api.reportMissing({
        packageCode: selectedCode,
        reportedBy: 'Customer Portal',
        notes: 'Customer reported package missing or delayed.',
      });
      setFeedback({ type: 'ok', text: res.message });
      await loadDetail(selectedCode);
      await loadOrders();
      onRefreshAll?.();
    } catch (err: any) {
      setFeedback({ type: 'err', text: err.message });
    }
  };

  const filtered = packages.filter((p) => {
    if (filter === 'delivered') return p.status === 'delivered';
    if (filter === 'transit') return p.status !== 'delivered';
    return true;
  });

  const currentStep = detail?.events?.length
    ? Math.max(...detail.events.map((e: any) => e.status_step))
    : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="font-display text-2xl font-bold text-[#202622]">My Orders</h1>
        <div className="inline-flex rounded-[8px] bg-white p-0.5 border border-[#E3E1D8] text-xs self-start">
          {[
            { id: 'all', label: 'All Orders' },
            { id: 'transit', label: 'In Transit' },
            { id: 'delivered', label: 'Delivered' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id as any)}
              className={`px-3 py-1.5 rounded-[6px] font-semibold transition ${
                filter === tab.id ? 'bg-[#173F35] text-white' : 'text-[#5A635D] hover:text-[#202622]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Consumer Order Cards Grid */}
      <div className="grid md:grid-cols-2 gap-4">
        {filtered.map((p) => {
          const isSelected = selectedCode === p.package_code;
          return (
            <div
              key={p.id}
              className={`cl-surface p-5 flex flex-col justify-between gap-4 transition ${
                isSelected ? 'border-[#173F35] ring-1 ring-[#173F35]/20' : 'hover:border-[#173F35]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-[8px] bg-[#EDF2E8] text-[#173F35] flex items-center justify-center shrink-0">
                    <Package className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="font-display font-bold text-sm text-[#202622]">
                      {p.product_name}
                    </div>
                    <div className="font-mono text-[11px] text-[#5A635D] mt-0.5">
                      {p.package_code} · Order {p.shipment_code}
                    </div>
                    <div className="text-[11px] text-[#5A635D] mt-0.5">
                      From {p.sender_name} → {p.destination_city}
                    </div>
                  </div>
                </div>
                <span
                  className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded-full whitespace-nowrap ${
                    p.is_missing
                      ? 'bg-[#FEF2F2] text-[#B91C1C]'
                      : p.status === 'delivered'
                      ? 'bg-[#EDF2E8] text-[#173F35]'
                      : 'bg-[#FAF0EB] text-[#D77B55]'
                  }`}
                >
                  {p.status.replaceAll('_', ' ')}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#E3E1D8]">
                <button
                  onClick={() => setSelectedCode(p.package_code)}
                  className="text-xs font-semibold text-[#173F35] hover:underline"
                >
                  View Details
                </button>
                <button
                  onClick={() => onTrackOnMap(p.package_code)}
                  className="cl-btn-primary px-3.5 py-1.5 text-xs inline-flex items-center gap-1"
                >
                  Track Package <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Selected Order Visual Delivery Timeline & OTP Panel */}
      {detail?.package && (
        <div className="cl-surface p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#E3E1D8] pb-4">
            <div>
              <div className="font-mono text-xs text-[#173F35] font-semibold">
                {detail.package.package_code}
              </div>
              <h2 className="font-display text-lg font-bold text-[#202622]">
                {detail.package.product_name}
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1 font-mono text-[#173F35] bg-[#EDF2E8] px-2.5 py-1 rounded-[6px]">
                <ShieldCheck className="w-3.5 h-3.5" /> QR Protected
              </span>
              <span className="inline-flex items-center gap-1 font-mono text-[#202622]">
                <Truck className="w-3.5 h-3.5 text-[#173F35]" />
                {detail.package.assigned_vehicle_code || 'Assigning'}
              </span>
            </div>
          </div>

          {detail.incidents?.some((i: any) => i.status === 'open') && (
            <div className="p-3.5 rounded-[8px] bg-[#FEF2F2] border border-red-200 text-xs text-[#B91C1C] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{detail.incidents.find((i: any) => i.status === 'open')?.description}</span>
            </div>
          )}

          {/* 6-Stage Consumer Delivery Timeline */}
          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {STEPS.map((st) => {
              const done = currentStep >= st.step;
              return (
                <div key={st.step} className="text-center">
                  <div className={`h-2 rounded-[2px] mb-1.5 ${done ? 'bg-[#173F35]' : 'bg-[#E3E1D8]'}`} />
                  <div className={`text-[11px] leading-tight ${done ? 'font-semibold text-[#202622]' : 'text-[#5A635D]'}`}>
                    {st.label}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8] text-xs">
            <span className="flex items-center gap-1.5 text-[#202622]">
              <MapPin className="w-4 h-4 text-[#173F35]" />
              Last verified at <strong>{detail.package.last_verified_location}</strong>
            </span>
            {detail.package.status !== 'delivered' && !detail.package.is_missing && (
              <button
                onClick={handleReportMissing}
                className="text-xs font-semibold text-[#D77B55] hover:underline self-start"
              >
                Report an Issue
              </button>
            )}
          </div>

          {/* OTP Verification */}
          {detail.package.status !== 'delivered' ? (
            <form onSubmit={handleVerifyOtp} className="p-4 rounded-[8px] bg-[#EDF2E8]/60 border border-[#B7C9A8] space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#173F35] flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4" /> OTP Delivery Confirmation
                </span>
                <span className="font-mono text-[11px] text-[#5A635D]">
                  Demo OTP: <strong className="text-[#202622]">{detail.package.delivery_otp}</strong>
                </span>
              </div>
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <input
                  required
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value)}
                  placeholder="Enter 6-digit OTP"
                  className="px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white font-mono"
                />
                <input
                  value={conditionNotes}
                  onChange={(e) => setConditionNotes(e.target.value)}
                  placeholder="Condition notes"
                  className="px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
                />
              </div>
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-[#5A635D]">
                  <input
                    type="checkbox"
                    checked={damageReported}
                    onChange={(e) => setDamageReported(e.target.checked)}
                  />
                  Report damaged item
                </label>
                <button type="submit" className="cl-btn-primary px-4 py-2 text-xs">
                  Verify OTP
                </button>
              </div>
            </form>
          ) : (
            <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-[#173F35] text-xs font-medium flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Delivered & OTP verified.
            </div>
          )}

          {feedback && (
            <div className={`p-3 rounded-[8px] text-xs font-medium ${feedback.type === 'ok' ? 'bg-[#EDF2E8] text-[#173F35]' : 'bg-[#FEF2F2] text-[#B91C1C]'}`}>
              {feedback.text}
            </div>
          )}

          {/* Compact History */}
          <details className="text-xs text-[#5A635D]">
            <summary className="cursor-pointer font-semibold text-[#202622]">
              View tracking history ({detail.events.length} events)
            </summary>
            <div className="mt-2 divide-y divide-[#E3E1D8] border border-[#E3E1D8] rounded-[8px]">
              {detail.events.map((ev: any) => (
                <div key={ev.id} className="p-2.5 flex justify-between gap-2 bg-white">
                  <span>
                    <strong className="font-mono text-[#173F35] uppercase">{ev.event_type.replaceAll('_', ' ')}</strong> · {ev.location}
                  </span>
                  <span className="font-mono text-[10px] shrink-0 flex items-center gap-1">
                    <Clock className="w-3 h-3" /> {ev.timestamp}
                  </span>
                </div>
              ))}
            </div>
          </details>
        </div>
      )}
    </div>
  );
}
