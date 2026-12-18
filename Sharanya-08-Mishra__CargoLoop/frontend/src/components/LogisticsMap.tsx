import { useState, useEffect } from 'react';
import { MapContainer, TileLayer, CircleMarker, Polyline, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Play, Pause, Info } from 'lucide-react';
import { api } from '../api';
import AnimatedIndiaMap from './AnimatedIndiaMap';

export default function LogisticsMap() {
  const [mapMode, setMapMode] = useState<'animated' | 'leaflet'>('animated');
  const [mapData, setMapData] = useState<any>(null);
  const [simulating, setSimulating] = useState(true);
  const [progress, setProgress] = useState(0.25);

  useEffect(() => {
    api.getMapData().then(setMapData);
  }, []);

  useEffect(() => {
    if (!simulating) return;
    const t = setInterval(() => {
      setProgress((p) => (p >= 0.92 ? 0.1 : Number((p + 0.04).toFixed(2))));
    }, 1500);
    return () => clearInterval(t);
  }, [simulating]);

  if (!mapData) {
    return <div className="p-8 text-center text-xs text-[#5A635D]">Loading corridor map...</div>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#202622]">Corridor Map</h1>
          <p className="text-xs text-[#5A635D] mt-0.5 flex items-center gap-1.5">
            <Info className="w-3.5 h-3.5 text-[#173F35]" />
            Simulated demonstration coordinates — not live GPS hardware.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-[8px] bg-white p-0.5 border border-[#E3E1D8] text-xs">
            <button
              onClick={() => setMapMode('animated')}
              className={`px-3 py-1.5 rounded-[6px] font-semibold transition ${
                mapMode === 'animated' ? 'bg-[#173F35] text-white' : 'text-[#5A635D]'
              }`}
            >
              Animated India Story
            </button>
            <button
              onClick={() => setMapMode('leaflet')}
              className={`px-3 py-1.5 rounded-[6px] font-semibold transition ${
                mapMode === 'leaflet' ? 'bg-[#173F35] text-white' : 'text-[#5A635D]'
              }`}
            >
              Interactive Leaflet Map
            </button>
          </div>
          {mapMode === 'leaflet' && (
            <button
              onClick={() => setSimulating((s) => !s)}
              className="cl-btn-primary px-3.5 py-2 text-xs inline-flex items-center gap-1.5"
            >
              {simulating ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {simulating ? 'Pause' : 'Simulate'}
            </button>
          )}
        </div>
      </div>

      {mapMode === 'animated' ? (
        <AnimatedIndiaMap />
      ) : (
        <>

      <div className="flex flex-wrap gap-5 text-xs text-[#5A635D]">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#173F35] inline-block" /> Returning Truck
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D77B55] inline-block" /> Outbound Truck
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#B91C1C] inline-block" /> Missing Cargo Alert
        </span>
      </div>

      <div className="cl-surface overflow-hidden h-[500px]">
        <MapContainer center={[15.8, 76.8]} zoom={6} className="h-full w-full z-0">
          <TileLayer
            attribution="&copy; OpenStreetMap contributors"
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          {mapData.vehicles.map((v: any) => {
            const hasRoute = v.origin_lat && v.destination_lat;
            const simLat = hasRoute
              ? v.origin_lat + (v.destination_lat - v.origin_lat) * progress
              : v.current_lat;
            const simLng = hasRoute
              ? v.origin_lng + (v.destination_lng - v.origin_lng) * progress
              : v.current_lng;

            return (
              <div key={v.id}>
                {hasRoute && (
                  <Polyline
                    positions={[
                      [v.origin_lat, v.origin_lng],
                      [v.destination_lat, v.destination_lng],
                    ]}
                    pathOptions={{
                      color: v.is_return_trip ? '#173F35' : '#D77B55',
                      weight: 2.5,
                      dashArray: v.is_return_trip ? '6 6' : undefined,
                    }}
                  />
                )}
                <CircleMarker
                  center={[simLat, simLng]}
                  radius={8}
                  pathOptions={{
                    color: '#ffffff',
                    weight: 2,
                    fillColor: v.is_return_trip ? '#173F35' : '#D77B55',
                    fillOpacity: 0.95,
                  }}
                >
                  <Popup>
                    <div className="text-xs space-y-1">
                      <div className="font-mono font-bold">{v.code}</div>
                      <div>{v.origin_city} → {v.destination_city}</div>
                      <div>Available: {v.available_weight_kg} / {v.max_weight_kg} kg</div>
                    </div>
                  </Popup>
                </CircleMarker>
              </div>
            );
          })}

          {mapData.missingPackages.map((m: any) => (
            <CircleMarker
              key={`missing-${m.id}`}
              center={[m.last_verified_lat, m.last_verified_lng]}
              radius={10}
              pathOptions={{
                color: '#ffffff',
                weight: 2,
                fillColor: '#B91C1C',
                fillOpacity: 0.95,
              }}
            >
              <Popup>
                <div className="text-xs space-y-1">
                  <div className="font-mono font-bold text-[#B91C1C]">MISSING: {m.package_code}</div>
                  <div>{m.product_name}</div>
                  <div>Last Verified: {m.last_verified_location}</div>
                </div>
              </Popup>
            </CircleMarker>
          ))}
        </MapContainer>
      </div>
        </>
      )}
    </div>
  );
}
