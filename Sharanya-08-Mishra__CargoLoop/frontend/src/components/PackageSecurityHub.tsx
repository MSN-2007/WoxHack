import { useState, useEffect, useRef } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Html5QrcodeScanner } from 'html5-qrcode';
import {
  QrCode,
  ShieldAlert,
  CheckCircle2,
  Camera,
  CameraOff,
  MapPin,
  Clock,
  Truck,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { api } from '../api';

const TIMELINE_STEPS = [
  { step: 1, key: 'registered', label: 'Registered' },
  { step: 2, key: 'pickup_verified', label: 'Pickup' },
  { step: 3, key: 'loaded', label: 'Loaded' },
  { step: 4, key: 'in_transit', label: 'In Transit' },
  { step: 5, key: 'checkpoint_verified', label: 'Checkpoint' },
  { step: 6, key: 'out_for_delivery', label: 'Out for Delivery' },
  { step: 7, key: 'delivered', label: 'Delivered' },
];

export default function PackageSecurityHub({ onRefreshAll }: { onRefreshAll?: () => void }) {
  const [packages, setPackages] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState('EM-PKG-0042');
  const [detail, setDetail] = useState<any>(null);

  const [scanCode, setScanCode] = useState('EM-PKG-0042');
  const [scanAction, setScanAction] = useState('loaded');
  const [scanVehicle, setScanVehicle] = useState('TRK-108');
  const [scanLocation, setScanLocation] = useState('Electronic City Hub, Bengaluru');
  const [scanHandler, setScanHandler] = useState('Loading Bay Operator');
  const [cameraActive, setCameraActive] = useState(false);
  const scannerRef = useRef<Html5QrcodeScanner | null>(null);

  const [securityAlert, setSecurityAlert] = useState<any>(null);
  const [scanSuccess, setScanSuccess] = useState<string | null>(null);

  const [otpInput, setOtpInput] = useState('');
  const [conditionNotes, setConditionNotes] = useState('Intact, tamper-evident seal verified');
  const [damageReported, setDamageReported] = useState(false);
  const [otpMessage, setOtpMessage] = useState<string | null>(null);
  const [otpError, setOtpError] = useState<string | null>(null);

  const loadAll = async () => {
    const [pkgs, vehs] = await Promise.all([api.getPackages(), api.getVehicles()]);
    setPackages(pkgs);
    setVehicles(vehs);
  };

  const loadDetail = async (code: string) => {
    try {
      const data = await api.getPackageDetail(code);
      setDetail(data);
    } catch {
      setDetail(null);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  useEffect(() => {
    if (selectedCode) loadDetail(selectedCode);
  }, [selectedCode]);

  useEffect(() => {
    if (cameraActive) {
      const scanner = new Html5QrcodeScanner(
        'qr-reader-region',
        { fps: 10, qrbox: { width: 220, height: 220 } },
        false
      );
      scanner.render(
        (decodedText) => {
          setScanCode(decodedText.trim());
          setSelectedCode(decodedText.trim());
          setCameraActive(false);
          scanner.clear().catch(() => {});
        },
        () => {}
      );
      scannerRef.current = scanner;
      return () => {
        scanner.clear().catch(() => {});
      };
    }
  }, [cameraActive]);

  const executeScan = async (
    codeOverride?: string,
    vehicleOverride?: string,
    actionOverride?: string
  ) => {
    const targetCode = codeOverride || scanCode;
    const targetVehicle = vehicleOverride || scanVehicle;
    const targetAction = actionOverride || scanAction;

    setSecurityAlert(null);
    setScanSuccess(null);

    try {
      const res = await api.scanPackage(targetCode, {
        action: targetAction,
        vehicleCode: targetVehicle,
        location: scanLocation,
        handlerName: scanHandler,
      });
      setScanSuccess(res.message);
      setSelectedCode(targetCode);
      await loadDetail(targetCode);
      await loadAll();
      onRefreshAll?.();
    } catch (err: any) {
      if (err.status === 409 && err.data?.alert) {
        setSecurityAlert(err.data);
        setSelectedCode(targetCode);
        await loadDetail(targetCode);
        onRefreshAll?.();
      } else {
        setSecurityAlert({ error: err.message });
      }
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpMessage(null);
    setOtpError(null);
    try {
      const res = await api.verifyDelivery(selectedCode, {
        otp: otpInput,
        verifiedBy: detail?.package?.receiver_name,
        conditionNotes,
        damageReported,
      });
      setOtpMessage(res.message);
      setOtpInput('');
      await loadDetail(selectedCode);
      await loadAll();
      onRefreshAll?.();
    } catch (err: any) {
      setOtpError(err.message);
    }
  };

  const currentStep = detail?.events?.length
    ? Math.max(...detail.events.map((e: any) => e.status_step))
    : 1;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold text-[#202622]">Package Security & QR</h1>

      {/* Genuine Critical Security Alert (Red reserved strictly for security incidents) */}
      {securityAlert && (
        <div className="rounded-[10px] bg-[#FEF2F2] border border-red-300 p-5 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[8px] bg-[#B91C1C] text-white flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#B91C1C]">
                  Security Incident #{securityAlert.incidentId} · Loading Rejected
                </div>
                <h3 className="font-display text-base font-bold text-[#7F1D1D]">
                  {securityAlert.error}
                </h3>
              </div>
            </div>
            <button
              onClick={() => setSecurityAlert(null)}
              className="text-xs font-medium text-[#B91C1C] hover:underline"
            >
              Dismiss
            </button>
          </div>

          {securityAlert.expectedVehicle && (
            <div className="grid sm:grid-cols-3 gap-3 text-xs">
              <div className="bg-white p-3 rounded-[8px] border border-[#E3E1D8]">
                <div className="text-[#5A635D]">Expected Vehicle</div>
                <div className="font-mono font-semibold text-[#173F35] text-sm mt-0.5">
                  {securityAlert.expectedVehicle.code}
                </div>
                <div className="text-[#5A635D]">{securityAlert.expectedVehicle.route}</div>
              </div>
              <div className="bg-white p-3 rounded-[8px] border border-red-200">
                <div className="text-[#B91C1C]">Incorrectly Scanned Vehicle</div>
                <div className="font-mono font-semibold text-[#B91C1C] text-sm mt-0.5">
                  {securityAlert.scannedVehicle.code}
                </div>
                <div className="text-[#5A635D]">{securityAlert.scannedVehicle.route}</div>
              </div>
              <div className="bg-white p-3 rounded-[8px] border border-[#E3E1D8]">
                <div className="text-[#5A635D]">Intended Destination</div>
                <div className="font-semibold text-[#202622] text-sm mt-0.5">
                  {securityAlert.intendedDestination}
                </div>
                <div className="font-mono text-[#5A635D]">{securityAlert.packageCode}</div>
              </div>
            </div>
          )}

          {securityAlert.recommendedAction && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white p-3.5 rounded-[8px] border border-[#E3E1D8]">
              <p className="text-xs text-[#202622]">
                <strong className="text-[#B91C1C]">Corrective Action: </strong>
                {securityAlert.recommendedAction}
              </p>
              <button
                onClick={() => {
                  setScanVehicle(securityAlert.expectedVehicle.code);
                  executeScan(securityAlert.packageCode, securityAlert.expectedVehicle.code, 'loaded');
                }}
                className="cl-btn-primary shrink-0 px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Correct & Re-Scan ({securityAlert.expectedVehicle.code})
              </button>
            </div>
          )}
        </div>
      )}

      {scanSuccess && (
        <div className="p-3.5 rounded-[8px] bg-[#EDF2E8] border border-[#B7C9A8] text-[#173F35] text-xs font-medium flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          {scanSuccess}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Scanner & Package Selector */}
        <div className="lg:col-span-5 space-y-5">
          <div className="cl-surface p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-sm text-[#202622] flex items-center gap-2">
                <QrCode className="w-4 h-4 text-[#173F35]" /> Loading Gate & QR Scanner
              </h2>
              <button
                onClick={() => setCameraActive((v) => !v)}
                className="cl-btn-secondary px-2.5 py-1 text-xs inline-flex items-center gap-1"
              >
                {cameraActive ? <CameraOff className="w-3.5 h-3.5" /> : <Camera className="w-3.5 h-3.5" />}
                {cameraActive ? 'Close' : 'Camera'}
              </button>
            </div>

            {cameraActive && (
              <div id="qr-reader-region" className="rounded-[8px] overflow-hidden border border-[#E3E1D8]" />
            )}

            {/* Misrouting Test Trigger */}
            <div className="p-3.5 rounded-[8px] bg-[#FAF0EB] border border-[#D77B55]/40 space-y-2">
              <div className="font-mono text-[11px] font-semibold text-[#202622]">
                MISROUTING VERIFICATION TEST
              </div>
              <p className="text-[11px] text-[#5A635D]">
                <span className="font-mono text-[#202622]">EM-PKG-0042</span> is assigned to{' '}
                <span className="font-mono text-[#173F35]">TRK-102</span> (Bengaluru → Hyderabad).
                Attempt loading onto <span className="font-mono text-[#B91C1C]">TRK-108</span> (Chennai).
              </p>
              <button
                onClick={() => {
                  setScanCode('EM-PKG-0042');
                  setScanVehicle('TRK-108');
                  setScanAction('loaded');
                  executeScan('EM-PKG-0042', 'TRK-108', 'loaded');
                }}
                className="w-full py-2 rounded-[6px] bg-[#D77B55] text-white text-xs font-semibold hover:opacity-90 transition"
              >
                Simulate Wrong-Truck Scan (EM-PKG-0042 → TRK-108)
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-[#5A635D] mb-1">Package ID</label>
                <input
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] font-mono"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#5A635D] mb-1">Scan Event</label>
                  <select
                    value={scanAction}
                    onChange={(e) => setScanAction(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white"
                  >
                    <option value="pickup_verified">Pickup Verified</option>
                    <option value="loaded">Load onto Vehicle</option>
                    <option value="in_transit">In Transit</option>
                    <option value="checkpoint_verified">Checkpoint Verified</option>
                    <option value="out_for_delivery">Out for Delivery</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-[#5A635D] mb-1">Vehicle at Bay</label>
                  <select
                    value={scanVehicle}
                    onChange={(e) => setScanVehicle(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8] bg-white font-mono"
                  >
                    {vehicles.map((v) => (
                      <option key={v.vehicle_id} value={v.code}>
                        {v.code} ({v.origin_city}→{v.destination_city})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-[#5A635D] mb-1">Location</label>
                  <input
                    value={scanLocation}
                    onChange={(e) => setScanLocation(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8]"
                  />
                </div>
                <div>
                  <label className="block font-medium text-[#5A635D] mb-1">Handler</label>
                  <input
                    value={scanHandler}
                    onChange={(e) => setScanHandler(e.target.value)}
                    className="w-full px-3 py-2 rounded-[6px] border border-[#E3E1D8]"
                  />
                </div>
              </div>
              <button
                onClick={() => executeScan()}
                className="cl-btn-primary w-full py-2.5 text-xs"
              >
                Verify & Record Scan
              </button>
            </div>
          </div>

          <div className="cl-surface p-5">
            <h3 className="font-display font-bold text-sm text-[#202622] mb-3">
              Individual Packages ({packages.length})
            </h3>
            <div className="divide-y divide-[#E3E1D8] max-h-60 overflow-y-auto">
              {packages.map((p) => (
                <button
                  key={p.id}
                  onClick={() => {
                    setSelectedCode(p.package_code);
                    setScanCode(p.package_code);
                  }}
                  className={`w-full text-left py-2.5 px-2 transition flex items-center justify-between ${
                    selectedCode === p.package_code ? 'bg-[#EDF2E8] rounded-[6px]' : 'hover:bg-[#FAFAF7]'
                  }`}
                >
                  <div>
                    <div className="font-mono font-semibold text-xs text-[#202622]">{p.package_code}</div>
                    <div className="text-[11px] text-[#5A635D] truncate max-w-[200px]">{p.product_name}</div>
                  </div>
                  <span
                    className={`font-mono text-[10px] px-2 py-0.5 rounded uppercase ${
                      p.is_missing
                        ? 'bg-[#FEF2F2] text-[#B91C1C]'
                        : 'bg-[#F7F6F0] text-[#173F35]'
                    }`}
                  >
                    {p.status.replaceAll('_', ' ')}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Package Digital Identity & Custody Timeline */}
        <div className="lg:col-span-7">
          {detail?.package ? (
            <div className="cl-surface p-6 space-y-6">
              <div className="flex flex-col sm:flex-row justify-between gap-4 border-b border-[#E3E1D8] pb-5">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-semibold text-base text-[#202622]">
                      {detail.package.package_code}
                    </span>
                    <span className="font-mono text-[10px] uppercase px-2 py-0.5 rounded bg-[#EDF2E8] text-[#173F35]">
                      {detail.package.status.replaceAll('_', ' ')}
                    </span>
                  </div>
                  <h3 className="font-display font-bold text-lg text-[#202622]">
                    {detail.package.product_name}
                  </h3>
                  <p className="text-xs text-[#5A635D]">{detail.package.description}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#5A635D] pt-1 font-mono">
                    <span>{detail.package.weight_kg} kg</span>
                    <span>{detail.package.dimensions_cm} cm</span>
                    <span>Dest: {detail.package.destination_city}</span>
                    <span>Vehicle: {detail.package.assigned_vehicle_code || 'Unassigned'}</span>
                  </div>
                </div>

                <div className="flex flex-col items-center p-3 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8] shrink-0">
                  <QRCodeSVG value={detail.package.package_code} size={92} level="M" fgColor="#173F35" />
                  <span className="font-mono text-[10px] text-[#5A635D] mt-1.5">ID-ONLY QR</span>
                </div>
              </div>

              {/* Last Verified Scan vs Simulated Vehicle Position */}
              <div className="grid sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
                  <div className="text-[#5A635D] flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#173F35]" /> Last Verified Package Scan
                  </div>
                  <div className="font-semibold text-[#202622] mt-1">
                    {detail.package.last_verified_location}
                  </div>
                  <div className="text-[11px] text-[#5A635D] mt-0.5">
                    Handler: {detail.package.last_handler_name}
                  </div>
                </div>
                <div className="p-3.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
                  <div className="text-[#5A635D] flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-[#202622]" /> Vehicle Position (Simulated GPS)
                  </div>
                  <div className="font-semibold text-[#202622] mt-1">
                    {detail.package.vehicle_current_city || 'Not Assigned'}
                  </div>
                  <div
                    className={`font-mono text-[11px] mt-0.5 font-semibold ${
                      detail.locationGapKm > 50 ? 'text-[#D77B55]' : 'text-[#173F35]'
                    }`}
                  >
                    Scan-to-Vehicle Gap: {detail.locationGapKm} km
                  </div>
                </div>
              </div>

              {/* 7-Stage Custody Progress */}
              <div>
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#5A635D] mb-2.5">
                  7-Stage Custody Verification
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {TIMELINE_STEPS.map((st) => {
                    const active = currentStep >= st.step;
                    return (
                      <div key={st.key} className="text-center">
                        <div
                          className={`h-1.5 rounded-[2px] mb-1.5 ${
                            active ? 'bg-[#173F35]' : 'bg-[#E3E1D8]'
                          }`}
                        />
                        <div
                          className={`text-[10px] leading-tight ${
                            active ? 'font-semibold text-[#202622]' : 'text-[#5A635D]'
                          }`}
                        >
                          {st.label}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Custody Event Log */}
              <div className="space-y-2">
                <div className="font-mono text-[11px] uppercase tracking-wider text-[#5A635D]">
                  Digital Custody Audit Log
                </div>
                <div className="divide-y divide-[#E3E1D8] border border-[#E3E1D8] rounded-[8px] max-h-48 overflow-y-auto">
                  {detail.events.map((ev: any) => (
                    <div key={ev.id} className="p-3 text-xs flex items-start justify-between gap-3 bg-white">
                      <div>
                        <span className="font-mono font-semibold text-[#173F35] uppercase">
                          {ev.event_type.replaceAll('_', ' ')}
                        </span>
                        <span className="text-[#5A635D]"> · {ev.location}</span>
                        <div className="text-[#202622] mt-0.5">{ev.notes}</div>
                        <div className="text-[11px] text-[#5A635D] mt-0.5">
                          Handler: {ev.handler_name} {ev.vehicle_code ? `· ${ev.vehicle_code}` : ''}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-[#5A635D] shrink-0 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {ev.timestamp}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Delivery OTP Verification */}
              {detail.package.status !== 'delivered' && (
                <form onSubmit={handleVerifyOtp} className="p-4 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8] space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#202622] flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-[#173F35]" /> Delivery OTP Sign-off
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
                      Report cargo damage
                    </label>
                    <button type="submit" className="cl-btn-primary px-4 py-2 text-xs">
                      Verify OTP & Deliver
                    </button>
                  </div>
                  {otpMessage && <div className="text-xs font-medium text-[#173F35]">{otpMessage}</div>}
                  {otpError && <div className="text-xs font-medium text-[#B91C1C]">{otpError}</div>}
                </form>
              )}
            </div>
          ) : (
            <div className="cl-surface p-8 text-center text-xs text-[#5A635D]">
              Select a package to inspect its digital identity and custody timeline.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
