import { useState, useEffect, useRef, useMemo } from 'react';
import {
  MapContainer,
  GeoJSON,
  Polyline,
  CircleMarker,
  Marker,
  Tooltip,
  Popup,
  Pane,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Play,
  Pause,
  RotateCcw,
  Maximize2,
  Minimize2,
  Info,
  Globe2,
  Crosshair,
} from 'lucide-react';

// Authentic Lat/Lng coordinates for all 11 Indian logistics hubs
const INDIA_CITIES = [
  { code: 'DEL', name: 'Delhi', lat: 28.6139, lng: 77.209, active: false, dir: 'top' as const },
  { code: 'AMD', name: 'Ahmedabad', lat: 23.0225, lng: 72.5714, active: false, dir: 'left' as const },
  { code: 'CCU', name: 'Kolkata', lat: 22.5726, lng: 88.3639, active: false, dir: 'right' as const },
  { code: 'NAG', name: 'Nagpur', lat: 21.1458, lng: 79.0882, active: false, dir: 'top' as const },
  { code: 'BOM', name: 'Mumbai', lat: 19.076, lng: 72.8777, active: true, dir: 'left' as const },
  { code: 'PNQ', name: 'Pune', lat: 18.5204, lng: 73.8567, active: true, dir: 'bottom' as const },
  { code: 'SLP', name: 'Solapur', lat: 17.6599, lng: 75.9064, active: true, dir: 'top' as const },
  { code: 'HYD', name: 'Hyderabad', lat: 17.385, lng: 78.4867, active: true, dir: 'right' as const },
  { code: 'KNL', name: 'Kurnool', lat: 15.8281, lng: 78.0373, active: true, dir: 'right' as const },
  { code: 'BLR', name: 'Bengaluru', lat: 12.9716, lng: 77.5946, active: true, dir: 'left' as const },
  { code: 'MAA', name: 'Chennai', lat: 13.0827, lng: 80.2707, active: true, dir: 'right' as const },
];

// Locally stored Indian Highway road-route geometry (NH-44, NH-48, NH-65, Mumbai-Pune Expwy)
const HIGHWAY_ROUTES: Record<string, [number, number][]> = {
  // NH-44: Bengaluru -> Chikkaballapur -> Anantapur -> Kurnool -> Jadcherla -> Hyderabad
  NH44_BLR_HYD: [
    [12.9716, 77.5946],
    [13.4355, 77.7315],
    [14.0846, 77.6001],
    [14.6819, 77.6006],
    [15.2756, 77.8265],
    [15.8281, 78.0373],
    [16.3642, 78.0658],
    [16.7623, 78.1419],
    [17.385, 78.4867],
  ],
  // NH-48: Bengaluru -> Hosur -> Krishnagiri -> Vellore -> Kanchipuram -> Chennai
  NH48_BLR_MAA: [
    [12.9716, 77.5946],
    [12.7409, 77.8253],
    [12.5186, 78.2137],
    [12.7852, 78.7166],
    [12.9165, 79.1325],
    [12.8342, 79.7036],
    [13.0827, 80.2707],
  ],
  // NH-65: Hyderabad -> Zaheerabad -> Humnabad -> Solapur -> Indapur -> Pune
  NH65_HYD_PNQ: [
    [17.385, 78.4867],
    [17.6815, 77.6074],
    [17.7721, 77.1292],
    [17.6599, 75.9064],
    [17.9125, 75.1185],
    [18.1135, 74.9962],
    [18.4771, 74.2621],
    [18.5204, 73.8567],
  ],
  // Mumbai-Pune Expressway: Pune -> Lonavala -> Panvel -> Mumbai
  EXPWY_PNQ_BOM: [
    [18.5204, 73.8567],
    [18.7546, 73.4062],
    [18.9894, 73.1175],
    [19.076, 72.8777],
  ],
};

// Interpolate position & heading angle along a road polyline
function interpolateRoute(coords: [number, number][], t: number) {
  const clamped = Math.max(0, Math.min(1, t));
  const totalSegs = coords.length - 1;
  const scaled = clamped * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [lat1, lng1] = coords[idx];
  const [lat2, lng2] = coords[idx + 1];
  const lat = lat1 + (lat2 - lat1) * localT;
  const lng = lng1 + (lng2 - lng1) * localT;
  // Screen-space bearing (0 deg = facing right/east)
  const dx = lng2 - lng1;
  const dy = -(lat2 - lat1);
  const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { lat, lng, angleDeg };
}

// Professional miniature SVG delivery truck icon (cargo compartment, cab, windshield, wheels)
function createTruckIcon(color: string, angleDeg: number, isAlert = false) {
  const ring = isAlert
    ? `<circle cx="18" cy="18" r="16" fill="rgba(185,28,28,0.16)" stroke="#B91C1C" stroke-width="1.2" />`
    : '';
  const html = `
    <div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
      <svg width="36" height="36" viewBox="0 0 36 36" style="transform:rotate(${angleDeg}deg);transition:transform 220ms linear;">
        ${ring}
        <g transform="translate(4, 10)">
          <!-- Cargo compartment -->
          <rect x="0" y="1" width="17" height="11" rx="2" fill="${color}" stroke="#FFFFFF" stroke-width="1.2"/>
          <!-- Driver cabin -->
          <path d="M17 3 H23 C24.5 3 25.5 4 26 5.5 L27 8.5 V12 H17 Z" fill="${color}" stroke="#FFFFFF" stroke-width="1.1"/>
          <!-- Windshield -->
          <path d="M19.5 4.5 H23 L24.5 7.5 H19.5 Z" fill="#F7F6F0" opacity="0.92"/>
          <!-- Wheels -->
          <circle cx="5.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
          <circle cx="13.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
          <circle cx="22.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
        </g>
      </svg>
    </div>
  `;
  return L.divIcon({
    html,
    className: '',
    iconSize: [36, 36],
    iconAnchor: [18, 18],
  });
}

interface StoryBeat {
  step: number;
  tag: string;
  title: string;
  detail: string;
  utilPct: number;
  savingsInr: number;
  co2Kg: number;
  alert?: string;
  trk102T: number;
  trk108T: number;
  trk309T: number;
  trk205T: number;
  trk108Alert?: boolean;
  trk309Alert?: boolean;
}

const STORY_BEATS: StoryBeat[] = [
  {
    step: 1,
    tag: '01 · PREDICTIVE RETURN-LOAD',
    title: 'TRK-102 approaches Bengaluru; return load predicted before arrival',
    detail: 'Journey Intelligence predicts TRK-102 availability at Bengaluru and identifies Hyderabad-bound demand along NH-44.',
    utilPct: 18,
    savingsInr: 0,
    co2Kg: 0,
    trk102T: 0.04,
    trk108T: 0.05,
    trk309T: 0.1,
    trk205T: 0.2,
  },
  {
    step: 2,
    tag: '02 · MULTI-BUSINESS POOLING',
    title: 'Compatible cargo pooled from Business A & Business B onto TRK-102',
    detail: 'Smart Meters (1,200 kg) and Edge Routers (1,850 kg) safely combined with compatibility checks passed.',
    utilPct: 56,
    savingsInr: 4600,
    co2Kg: 148,
    trk102T: 0.16,
    trk108T: 0.18,
    trk309T: 0.25,
    trk205T: 0.45,
  },
  {
    step: 3,
    tag: '03 · UTILIZATION LIFT',
    title: 'TRK-102 utilization climbs from 18% to 74% along NH-44',
    detail: 'Profitability engine confirms +₹10,613 net profit after detour diesel and handling costs.',
    utilPct: 74,
    savingsInr: 7800,
    co2Kg: 214,
    trk102T: 0.34,
    trk108T: 0.35,
    trk309T: 0.38,
    trk205T: 0.72,
  },
  {
    step: 4,
    tag: '04 · REVERSE LOGISTICS PICKUP',
    title: 'Reusable HDPE crates added along the return corridor',
    detail: 'Reverse Logistics Marketplace consolidates returnable packaging onto TRK-102 at an 18% backhaul discount.',
    utilPct: 86,
    savingsInr: 9920,
    co2Kg: 288,
    trk102T: 0.52,
    trk108T: 0.52,
    trk309T: 0.46,
    trk205T: 0.95,
  },
  {
    step: 5,
    tag: '05 · INDIVIDUAL PACKAGE QR VERIFICATION',
    title: 'EM-PKG-0042 scanned with privacy-safe QR identity at Kurnool checkpoint',
    detail: 'Digital chain-of-custody logs timestamp, checkpoint location, and handler for every individual package.',
    utilPct: 86,
    savingsInr: 9920,
    co2Kg: 288,
    trk102T: 0.64,
    trk108T: 0.64,
    trk309T: 0.48,
    trk205T: 0.75,
  },
  {
    step: 6,
    tag: '06 · WRONG-VEHICLE DETECTION',
    title: 'ALERT: EM-PKG-0042 blocked from loading onto TRK-108 (NH-48 to Chennai)',
    detail: 'CargoLoop rejects loading confirmation, logs Security Incident, and redirects package to TRK-102.',
    utilPct: 86,
    savingsInr: 9920,
    co2Kg: 288,
    alert: 'MISROUTING BLOCKED: EM-PKG-0042 → TRK-108 REJECTED',
    trk102T: 0.72,
    trk108T: 0.72,
    trk309T: 0.5,
    trk205T: 0.55,
    trk108Alert: true,
  },
  {
    step: 7,
    tag: '07 · VEHICLE BREAKDOWN (DIGITAL TWIN)',
    title: 'TRK-309 reports breakdown near Solapur on NH-65 (Hyderabad → Pune)',
    detail: 'Digital Twin identifies affected packages and scans nearby fleet for compatible spare capacity.',
    utilPct: 86,
    savingsInr: 9920,
    co2Kg: 288,
    alert: 'BREAKDOWN DETECTED: TRK-309 AT SOLAPUR (NH-65)',
    trk102T: 0.84,
    trk108T: 0.85,
    trk309T: 0.5,
    trk205T: 0.35,
    trk309Alert: true,
  },
  {
    step: 8,
    tag: '08 · EMERGENCY LOAD REDISTRIBUTION',
    title: 'Backup truck TRK-205 dispatched to Solapur; QR-verified transfer completed',
    detail: 'Affected businesses notified automatically; individual package QR scans verify transfer onto TRK-205.',
    utilPct: 88,
    savingsInr: 11200,
    co2Kg: 312,
    trk102T: 0.94,
    trk108T: 0.95,
    trk309T: 0.5,
    trk205T: 0.15,
  },
  {
    step: 9,
    tag: '09 · OTP-VERIFIED DELIVERY',
    title: 'All pooled & recovered packages delivered with 6-digit OTP sign-off',
    detail: 'Zero lost cargo, zero misrouted packages, complete custody audit trail closed in SQLite.',
    utilPct: 88,
    savingsInr: 12400,
    co2Kg: 346,
    trk102T: 1.0,
    trk108T: 1.0,
    trk309T: 0.5,
    trk205T: 0.0,
  },
  {
    step: 10,
    tag: '10 · FINAL IMPACT SUMMARY',
    title: 'No wasted miles. No lost cargo.',
    detail: '88% utilization · ₹12,400 saved · 346 kg CO₂ avoided · 1 misrouting prevented · 1 breakdown recovered.',
    utilPct: 88,
    savingsInr: 12400,
    co2Kg: 346,
    trk102T: 1.0,
    trk108T: 1.0,
    trk309T: 0.5,
    trk205T: 0.0,
  },
];

const NATIONAL_BOUNDS: L.LatLngBoundsExpression = [
  [6.5, 67.5],
  [37.2, 97.5],
];

const JOURNEY_BOUNDS: L.LatLngBoundsExpression = [
  [12.2, 72.2],
  [19.8, 81.2],
];

function MapViewportController({ viewMode, resetNonce }: { viewMode: 'national' | 'journey'; resetNonce: number }) {
  const map = useMap();
  useEffect(() => {
    const target = viewMode === 'national' ? NATIONAL_BOUNDS : JOURNEY_BOUNDS;
    map.flyToBounds(target, { padding: [24, 24], duration: 0.85 });
  }, [viewMode, resetNonce, map]);
  return null;
}

export default function AnimatedIndiaMap() {
  const [geoData, setGeoData] = useState<any>(null);
  const [viewMode, setViewMode] = useState<'national' | 'journey'>('journey');
  const [resetNonce, setResetNonce] = useState(0);
  const [beatIdx, setBeatIdx] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [speed, setSpeed] = useState<0.5 | 1 | 2>(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  // Load locally stored authentic India GeoJSON
  useEffect(() => {
    fetch('/data/india-states.geojson')
      .then((r) => r.json())
      .then(setGeoData)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!playing) return;
    const ms = Math.round(2800 / speed);
    const t = setInterval(() => {
      setBeatIdx((prev) => (prev + 1) % STORY_BEATS.length);
    }, ms);
    return () => clearInterval(t);
  }, [playing, speed]);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement && containerRef.current) {
      containerRef.current.requestFullscreen?.().catch(() => {});
      setIsFullscreen(true);
    } else if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const beat = STORY_BEATS[beatIdx];

  const trucks = useMemo(() => {
    const p102 = interpolateRoute(HIGHWAY_ROUTES.NH44_BLR_HYD, beat.trk102T);
    const p108 = interpolateRoute(HIGHWAY_ROUTES.NH48_BLR_MAA, beat.trk108T);
    const p309 = interpolateRoute(HIGHWAY_ROUTES.NH65_HYD_PNQ, beat.trk309T);
    const p205 = interpolateRoute(HIGHWAY_ROUTES.EXPWY_PNQ_BOM, beat.trk205T);

    return [
      {
        id: 'TRK-102',
        route: 'NH-44: Bengaluru → Hyderabad',
        info: `Pooled Return Truck · ${beat.utilPct}% utilized`,
        pos: p102,
        icon: createTruckIcon('#173F35', p102.angleDeg, false),
      },
      {
        id: 'TRK-108',
        route: 'NH-48: Bengaluru → Chennai',
        info: beat.trk108Alert ? 'ALERT: Wrong-vehicle load blocked (EM-PKG-0042)' : 'Outbound Freight Carrier',
        pos: p108,
        icon: createTruckIcon(beat.trk108Alert ? '#B91C1C' : '#5A635D', p108.angleDeg, beat.trk108Alert),
      },
      {
        id: 'TRK-309',
        route: 'NH-65: Hyderabad → Pune',
        info: beat.trk309Alert ? 'ALERT: Breakdown near Solapur — Redistribution active' : 'Reverse Logistics Corridor',
        pos: p309,
        icon: createTruckIcon(beat.trk309Alert ? '#B91C1C' : '#202622', p309.angleDeg, beat.trk309Alert),
      },
      {
        id: 'TRK-205',
        route: 'Expressway: Pune ↔ Mumbai',
        info: 'Refrigerated Van · Backup Redistribution Unit',
        pos: p205,
        icon: createTruckIcon('#D77B55', p205.angleDeg, false),
      },
    ];
  }, [beat]);

  return (
    <div ref={containerRef} className="cl-surface overflow-hidden bg-white">
      {/* Presentation Control Bar */}
      <div className="px-4 py-3 border-b border-[#E3E1D8] bg-[#FAFAF7] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 text-xs">
          <span className="font-mono font-semibold text-[#173F35]">GEOJSON INDIA NETWORK</span>
          <span className="text-[#5A635D] hidden sm:inline-flex items-center gap-1">
            <Info className="w-3.5 h-3.5" /> Simulated GPS tracking
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* National View vs Journey View */}
          <div className="inline-flex rounded-[6px] border border-[#E3E1D8] bg-white p-0.5 text-[11px] font-medium">
            <button
              onClick={() => setViewMode('national')}
              className={`px-2.5 py-1 rounded-[4px] inline-flex items-center gap-1 ${
                viewMode === 'national' ? 'bg-[#173F35] text-white' : 'text-[#5A635D]'
              }`}
            >
              <Globe2 className="w-3 h-3" /> National View
            </button>
            <button
              onClick={() => setViewMode('journey')}
              className={`px-2.5 py-1 rounded-[4px] inline-flex items-center gap-1 ${
                viewMode === 'journey' ? 'bg-[#173F35] text-white' : 'text-[#5A635D]'
              }`}
            >
              <Crosshair className="w-3 h-3" /> Journey View
            </button>
          </div>

          <button
            onClick={() => setPlaying((p) => !p)}
            className="cl-btn-primary px-3 py-1.5 text-xs inline-flex items-center gap-1"
          >
            {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            {playing ? 'Pause' : 'Play'}
          </button>

          <button
            onClick={() => { setBeatIdx(0); setPlaying(true); setResetNonce((n) => n + 1); }}
            className="cl-btn-secondary px-2.5 py-1.5 text-xs"
            title="Restart & Reset View"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          <div className="inline-flex rounded-[6px] border border-[#E3E1D8] bg-white p-0.5 text-[11px] font-mono">
            {([0.5, 1, 2] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSpeed(s)}
                className={`px-2 py-1 rounded-[4px] ${speed === s ? 'bg-[#173F35] text-white' : 'text-[#5A635D]'}`}
              >
                {s}×
              </button>
            ))}
          </div>

          <button
            onClick={toggleFullscreen}
            className="cl-btn-secondary px-2.5 py-1.5 text-xs"
            title="Toggle full-screen presentation"
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* Authentic Leaflet GeoJSON Map */}
        <div className="lg:col-span-8 h-[480px] relative border-b lg:border-b-0 lg:border-r border-[#E3E1D8]">
          <MapContainer
            bounds={JOURNEY_BOUNDS}
            zoomControl={true}
            scrollWheelZoom={true}
            className="h-full w-full cargoloop-leaflet-canvas z-0"
            attributionControl={true}
          >
            <MapViewportController viewMode={viewMode} resetNonce={resetNonce} />

            {/* Authentic Local India GeoJSON with State Boundaries (zIndex 350) */}
            <Pane name="india-land" style={{ zIndex: 350 }}>
              {geoData && (
                <GeoJSON
                  data={geoData}
                  style={{
                    fillColor: '#DDE7D5',
                    fillOpacity: 1,
                    color: '#9CB38E',
                    weight: 1,
                  }}
                />
              )}
            </Pane>

            {/* Highway Corridors rendered ABOVE land polygons (zIndex 450) */}
            <Pane name="route-lines" style={{ zIndex: 450 }}>
              {Object.entries(HIGHWAY_ROUTES).map(([key, coords]) => (
                <div key={key}>
                  {/* Subtle solid road under-stroke for high contrast */}
                  <Polyline
                    positions={coords}
                    pathOptions={{
                      color: '#FFFFFF',
                      weight: key === 'NH44_BLR_HYD' ? 5.5 : 4,
                      opacity: 0.85,
                    }}
                  />
                  {/* Animated forest-green dashed route line */}
                  <Polyline
                    positions={coords}
                    pathOptions={{
                      color: key === 'NH44_BLR_HYD' ? '#173F35' : '#23584B',
                      weight: key === 'NH44_BLR_HYD' ? 3.5 : 2.5,
                      opacity: 0.95,
                      dashArray: '8 6',
                      className: 'cl-animated-route',
                    }}
                  />
                </div>
              ))}
            </Pane>

            {/* 11 Authentic Lat/Lng City Markers (zIndex 500) */}
            <Pane name="city-nodes" style={{ zIndex: 500 }}>
              {INDIA_CITIES.map((c) => (
                <CircleMarker
                  key={c.code}
                  center={[c.lat, c.lng]}
                  radius={c.active ? 5 : 3.5}
                  pathOptions={{
                    color: '#FFFFFF',
                    weight: 1.8,
                    fillColor: c.active ? '#D77B55' : '#173F35',
                    fillOpacity: 1,
                  }}
                >
                  <Tooltip
                    permanent={viewMode === 'journey' ? c.active : ['DEL', 'BOM', 'BLR', 'HYD', 'MAA', 'CCU', 'AMD'].includes(c.code)}
                    direction={c.dir}
                    offset={[0, 0]}
                    className="cl-city-tooltip"
                  >
                    {c.name}
                  </Tooltip>
                </CircleMarker>
              ))}
            </Pane>

            {/* Miniature Rotated SVG Delivery Trucks (Details on Hover/Click — No Clutter) */}
            {trucks.map((t) => (
              <Marker key={t.id} position={[t.pos.lat, t.pos.lng]} icon={t.icon}>
                <Tooltip direction="top" offset={[0, -14]}>
                  <span className="font-mono font-semibold text-xs">{t.id}</span> · {t.route}
                </Tooltip>
                <Popup>
                  <div className="text-xs space-y-1">
                    <div className="font-mono font-bold text-[#173F35]">{t.id}</div>
                    <div className="font-medium text-[#202622]">{t.route}</div>
                    <div className="text-[#5A635D]">{t.info}</div>
                    <div className="font-mono text-[10px] text-[#5A635D]">Simulated GPS position</div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </MapContainer>

          {/* Subtle GeoJSON Source Attribution */}
          <div className="absolute bottom-2 left-2 z-[400] bg-white/90 border border-[#E3E1D8] rounded px-2 py-0.5 text-[10px] text-[#5A635D] font-mono">
            Boundary: India GeoJSON (Survey of India aligned) · Local Offline Dataset
          </div>
        </div>

        {/* Live Narrative & Metrics Panel */}
        <div className="lg:col-span-4 p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#173F35]">
              {beat.tag}
            </div>
            <h2 className="font-display text-lg font-bold text-[#202622] leading-snug">
              {beat.title}
            </h2>
            <p className="text-xs text-[#5A635D] leading-relaxed">{beat.detail}</p>

            {beat.alert && (
              <div className="p-3 rounded-[8px] bg-[#FEF2F2] border border-red-200 font-mono text-[11px] font-semibold text-[#B91C1C]">
                {beat.alert}
              </div>
            )}

            <p className="text-[11px] text-[#5A635D] pt-1">
              Hover or click any truck on the map for route and load details.
            </p>
          </div>

          {/* Live Story Metrics */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
              <div className="text-[10px] text-[#5A635D]">Utilization</div>
              <div className="font-mono text-sm font-semibold text-[#173F35] mt-0.5">{beat.utilPct}%</div>
            </div>
            <div className="p-2.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
              <div className="text-[10px] text-[#5A635D]">Savings</div>
              <div className="font-mono text-sm font-semibold text-[#202622] mt-0.5">₹{beat.savingsInr.toLocaleString()}</div>
            </div>
            <div className="p-2.5 rounded-[8px] bg-[#F7F6F0] border border-[#E3E1D8]">
              <div className="text-[10px] text-[#5A635D]">CO₂ Avoided</div>
              <div className="font-mono text-sm font-semibold text-[#173F35] mt-0.5">{beat.co2Kg} kg</div>
            </div>
          </div>

          {/* 10-Beat Scrubber */}
          <div className="space-y-2">
            <div className="flex justify-between font-mono text-[10px] text-[#5A635D]">
              <span>STEP {beat.step} / {STORY_BEATS.length}</span>
              <span>CLICK STEP TO JUMP</span>
            </div>
            <div className="grid grid-cols-10 gap-1">
              {STORY_BEATS.map((b, idx) => (
                <button
                  key={b.step}
                  onClick={() => { setBeatIdx(idx); setPlaying(false); }}
                  className={`h-2 rounded-[2px] transition ${
                    idx <= beatIdx ? 'bg-[#173F35]' : 'bg-[#E3E1D8] hover:bg-[#B7C9A8]'
                  }`}
                  title={b.title}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
