import { useState, useEffect, useMemo } from 'react';
import {
  MapContainer,
  GeoJSON,
  Polyline,
  CircleMarker,
  Marker,
  Tooltip,
  Pane,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Truck, MapPin, ShieldCheck, Info } from 'lucide-react';
import { api } from '../api';

const CITY_COORDS: Record<string, [number, number]> = {
  Bengaluru: [12.9716, 77.5946],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
  Mumbai: [19.076, 72.8777],
};

function createTruckMarker(angleDeg: number) {
  const html = `
    <div style="width:36px;height:36px;display:flex;align-items:center;justify-content:center;">
      <svg width="36" height="36" viewBox="0 0 36 36" style="transform:rotate(${angleDeg}deg);transition:transform 250ms linear;">
        <g transform="translate(4, 10)">
          <rect x="0" y="1" width="17" height="11" rx="2" fill="#173F35" stroke="#FFFFFF" stroke-width="1.2"/>
          <path d="M17 3 H23 C24.5 3 25.5 4 26 5.5 L27 8.5 V12 H17 Z" fill="#173F35" stroke="#FFFFFF" stroke-width="1.1"/>
          <path d="M19.5 4.5 H23 L24.5 7.5 H19.5 Z" fill="#F7F6F0" opacity="0.92"/>
          <circle cx="5.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
          <circle cx="13.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
          <circle cx="22.5" cy="13" r="2.2" fill="#202622" stroke="#FFFFFF" stroke-width="0.9"/>
        </g>
      </svg>
    </div>
  `;
  return L.divIcon({ html, className: '', iconSize: [36, 36], iconAnchor: [18, 18] });
}

function FitRouteBounds({ coords }: { coords: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (coords.length >= 2) {
      map.flyToBounds(coords as L.LatLngBoundsExpression, { padding: [50, 50], duration: 0.75 });
    }
  }, [coords, map]);
  return null;
}

export default function CustomerTrackingMap({ initialPackageCode }: { initialPackageCode?: string }) {
  const [geoData, setGeoData] = useState<any>(null);
  const [packages, setPackages] = useState<any[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>(initialPackageCode || '');
  const [detail, setDetail] = useState<any>(null);
  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [routeMeta, setRouteMeta] = useState<{ distanceKm?: number; durationMins?: number }>({});
  const [simProgress, setSimProgress] = useState(0.45);

  useEffect(() => {
    fetch('/data/india-states.geojson').then((r) => r.json()).then(setGeoData).catch(() => {});
    api.getPackages().then((list) => {
      setPackages(list);
      if (list.length > 0 && !selectedCode) {
        setSelectedCode(initialPackageCode || list[0].package_code);
      }
    });
  }, []);

  useEffect(() => {
    if (initialPackageCode) setSelectedCode(initialPackageCode);
  }, [initialPackageCode]);

  useEffect(() => {
    if (!selectedCode) return;
    api.getPackageDetail(selectedCode).then(async (d) => {
      setDetail(d);
      const fromCoord: [number, number] = [d.package.last_verified_lat || 12.9716, d.package.last_verified_lng || 77.5946];
      const toCoord: [number, number] = CITY_COORDS[d.package.destination_city] || [17.385, 78.4867];
      try {
        const r = await api.getRoadRoute(fromCoord[0], fromCoord[1], toCoord[0], toCoord[1]);
        setRouteCoords(r.coordinates?.length >= 2 ? r.coordinates : [fromCoord, toCoord]);
        setRouteMeta({ distanceKm: r.distanceKm, durationMins: r.durationMins });
      } catch {
        setRouteCoords([fromCoord, toCoord]);
      }
    });
  }, [selectedCode]);

  // Smooth simulated truck movement along the selected package's route
  useEffect(() => {
    const t = setInterval(() => {
      setSimProgress((p) => (p >= 0.92 ? 0.15 : Number((p + 0.03).toFixed(2))));
    }, 900);
    return () => clearInterval(t);
  }, []);

  const truckPos = useMemo(() => {
    if (routeCoords.length < 2) return null;
    const total = routeCoords.length - 1;
    const scaled = simProgress * total;
    const idx = Math.min(total - 1, Math.floor(scaled));
    const localT = scaled - idx;
    const [lat1, lng1] = routeCoords[idx];
    const [lat2, lng2] = routeCoords[idx + 1];
    const lat = lat1 + (lat2 - lat1) * localT;
    const lng = lng1 + (lng2 - lng1) * localT;
    const angleDeg = (Math.atan2(-(lat2 - lat1), lng2 - lng1) * 180) / Math.PI;
    return { lat, lng, icon: createTruckMarker(angleDeg) };
  }, [routeCoords, simProgress]);

  const remainingKm = routeMeta.distanceKm
    ? Math.max(0, Math.round(routeMeta.distanceKm * (1 - simProgress)))
    : null;

  return (
    <div className="space-y-5">
      {/* Header + Package Selector Dropdown */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202622]">Live Tracking Map</h1>
          <p className="text-xs text-[#5A635D] flex items-center gap-1.5 mt-0.5">
            <Info className="w-3.5 h-3.5 text-[#173F35]" />
            Simulated vehicle movement — not connected to live GPS hardware.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label className="text-xs font-medium text-[#5A635D]">Select Order:</label>
          <select
            value={selectedCode}
            onChange={(e) => setSelectedCode(e.target.value)}
            className="px-3 py-2 rounded-[8px] border border-[#E3E1D8] bg-white font-mono text-xs font-semibold text-[#202622]"
          >
            {packages.map((p) => (
              <option key={p.id} value={p.package_code}>
                {p.package_code} — {p.product_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Selected Order Summary Strip */}
      {detail?.package && (
        <div className="grid sm:grid-cols-4 gap-3 text-xs">
          <div className="cl-surface p-3.5">
            <div className="text-[#5A635D]">Assigned Truck</div>
            <div className="font-mono font-semibold text-[#173F35] mt-0.5 flex items-center gap-1">
              <Truck className="w-3.5 h-3.5" />
              {detail.package.assigned_vehicle_code || 'Assigning'}
            </div>
          </div>
          <div className="cl-surface p-3.5">
            <div className="text-[#5A635D]">Last Verified Checkpoint</div>
            <div className="font-semibold text-[#202622] mt-0.5 truncate">
              {detail.package.last_verified_location}
            </div>
          </div>
          <div className="cl-surface p-3.5">
            <div className="text-[#5A635D]">Destination</div>
            <div className="font-semibold text-[#202622] mt-0.5 flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-[#D77B55]" />
              {detail.package.destination_city}
            </div>
          </div>
          <div className="cl-surface p-3.5">
            <div className="text-[#5A635D]">Est. Remaining</div>
            <div className="font-mono font-semibold text-[#202622] mt-0.5 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5 text-[#173F35]" />
              {remainingKm !== null ? `${remainingKm} km` : 'In Transit'}
            </div>
          </div>
        </div>
      )}

      {/* Large Dedicated Single-Order Map */}
      <div className="cl-surface overflow-hidden h-[480px]">
        <MapContainer
          center={[15.8, 77.5]}
          zoom={6}
          className="h-full w-full cargoloop-leaflet-canvas z-0"
        >
          {routeCoords.length >= 2 && <FitRouteBounds coords={routeCoords} />}

          <Pane name="cust-land" style={{ zIndex: 350 }}>
            {geoData && (
              <GeoJSON
                data={geoData}
                style={{ fillColor: '#DDE7D5', fillOpacity: 1, color: '#9CB38E', weight: 1 }}
              />
            )}
          </Pane>

          <Pane name="cust-route" style={{ zIndex: 450 }}>
            {routeCoords.length >= 2 && (
              <>
                <Polyline positions={routeCoords} pathOptions={{ color: '#FFFFFF', weight: 6, opacity: 0.9 }} />
                <Polyline
                  positions={routeCoords}
                  pathOptions={{
                    color: '#173F35',
                    weight: 3.5,
                    dashArray: '8 6',
                    className: 'cl-animated-route',
                  }}
                />
              </>
            )}
          </Pane>

          <Pane name="cust-pins" style={{ zIndex: 500 }}>
            {routeCoords.length >= 2 && (
              <>
                <CircleMarker
                  center={routeCoords[0]}
                  radius={6}
                  pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#173F35', fillOpacity: 1 }}
                >
                  <Tooltip permanent direction="top" className="cl-city-tooltip">
                    Last Verified: {detail?.package?.last_verified_location}
                  </Tooltip>
                </CircleMarker>
                <CircleMarker
                  center={routeCoords[routeCoords.length - 1]}
                  radius={6}
                  pathOptions={{ color: '#FFFFFF', weight: 2, fillColor: '#D77B55', fillOpacity: 1 }}
                >
                  <Tooltip permanent direction="top" className="cl-city-tooltip">
                    Destination: {detail?.package?.destination_city}
                  </Tooltip>
                </CircleMarker>
              </>
            )}
          </Pane>

          {truckPos && (
            <Marker position={[truckPos.lat, truckPos.lng]} icon={truckPos.icon}>
              <Tooltip direction="top" offset={[0, -14]}>
                {detail?.package?.assigned_vehicle_code || 'Assigned Truck'} · Carrying {selectedCode}
              </Tooltip>
            </Marker>
          )}
        </MapContainer>
      </div>
    </div>
  );
}
