import { useEffect, useRef, useState, type ReactNode } from 'react';
import L from 'leaflet';
import 'leaflet-draw';
import { MapContainer, Marker, Polygon, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { GeoPolygon, HelpRequestDTO, PriorityLevel, ShelterDTO, VolunteerDTO, HazardZoneDTO } from '@shared/types';
import { PRIORITY_COLOR, COLORS, occupancyColor } from '@/lib/theme';
import { initials } from '@/lib/format';

export const HYDERABAD: [number, number] = [17.3742, 78.4905];

export function BaseMap({ children, center = HYDERABAD, zoom = 13, className = 'h-full w-full', onClick }: { children?: ReactNode; center?: [number, number]; zoom?: number; className?: string; onClick?: (lat: number, lng: number) => void }) {
  return (
    <MapContainer center={center} zoom={zoom} className={className} scrollWheelZoom zoomControl>
      <Tiles />
      {onClick && <ClickHandler onClick={onClick} />}
      {children}
    </MapContainer>
  );
}

// Free, keyless tile sources. If OSM refuses (usage policy / rate limit), switch to Esri once.
const TILES = [
  { url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' },
  { url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', attribution: 'Tiles &copy; Esri' },
];
let tileSource = 0; // shared so every map uses the source that worked

function Tiles() {
  const [idx, setIdx] = useState(tileSource);
  const errors = useRef(0);
  const t = TILES[idx];
  return (
    <TileLayer
      key={idx}
      url={t.url}
      attribution={t.attribution}
      maxZoom={19}
      eventHandlers={{
        tileerror: () => {
          if (idx < TILES.length - 1 && ++errors.current >= 3) {
            tileSource = idx + 1;
            setIdx(idx + 1);
          }
        },
      }}
    />
  );
}

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onClick(+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)) });
  return null;
}

/** Re-centre when the target changes (e.g. after GPS). */
export function Recenter({ to, zoom }: { to: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(to, zoom ?? map.getZoom(), { duration: 0.8 });
  }, [to[0], to[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

const div = (html: string, size: number, className = 'sos-marker') => L.divIcon({ html, className, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });

export const requestIcon = (level: PriorityLevel, selected = false) =>
  div(`<div class="marker-dot ${level === 'CRITICAL' ? 'is-critical' : ''} ${selected ? 'is-selected' : ''}" style="background:${PRIORITY_COLOR[level]}"></div>`, 22);
export const homeIcon = () => div('<div class="marker-home"></div>', 26);

export function RequestMarker({ r, onClick, selected }: { r: HelpRequestDTO; onClick?: () => void; selected?: boolean }) {
  return (
    <Marker position={[r.profile.lat, r.profile.lng]} icon={requestIcon(r.priorityLevel, selected)} eventHandlers={onClick ? { click: onClick } : undefined} keyboard title={`${r.profile.fullName}, ${r.priorityLevel}`}>
      <Tooltip direction="top" offset={[0, -10]}>
        <b>{r.profile.fullName}</b> · {r.priorityLevel} {r.priorityScore}
        <br />
        {r.profile.locality}
      </Tooltip>
    </Marker>
  );
}

/** Volunteer marker that glides smoothly to each new position. */
export function VolunteerMarker({ v, label }: { v: Pick<VolunteerDTO, 'id' | 'name' | 'lat' | 'lng' | 'available' | 'activeAssignmentCount'>; label?: string }) {
  const ref = useRef<L.Marker>(null);
  const first = useRef<[number, number]>([v.lat, v.lng]);
  useEffect(() => {
    const m = ref.current;
    if (!m) return;
    const from = m.getLatLng();
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 1200);
      m.setLatLng([from.lat + (v.lat - from.lat) * k, from.lng + (v.lng - from.lng) * k]);
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [v.lat, v.lng]);
  const cls = !v.available ? 'is-off' : v.activeAssignmentCount > 0 ? 'is-busy' : '';
  return (
    <Marker ref={ref} position={first.current} icon={div(`<div class="marker-volunteer ${cls}">${initials(v.name)}</div>`, 30)} zIndexOffset={500}>
      <Tooltip direction="top" offset={[0, -14]}>{label ?? `${v.name} · ${v.available ? (v.activeAssignmentCount ? 'On mission' : 'Available') : 'Off duty'}`}</Tooltip>
    </Marker>
  );
}

export function ShelterMarker({ s }: { s: ShelterDTO }) {
  const ratio = s.occupancy / s.capacity;
  const html = `<div class="marker-shelter"><div style="padding:2px 0">⌂ ${Math.round(ratio * 100)}%</div><div class="bar"><span style="width:${Math.min(100, ratio * 100)}%;background:${occupancyColor(ratio)}"></span></div></div>`;
  return (
    <Marker position={[s.lat, s.lng]} icon={L.divIcon({ html, className: 'sos-marker', iconSize: [40, 24], iconAnchor: [20, 12] })}>
      <Tooltip direction="top" offset={[0, -12]}>
        <b>{s.name}</b>
        <br />
        {s.occupancy}/{s.capacity} people{s.accessible ? ' · ♿ accessible' : ''}
      </Tooltip>
    </Marker>
  );
}

export const toLatLngs = (p: GeoPolygon) => p.coordinates[0].map(([lng, lat]) => [lat, lng] as [number, number]);

export function ZoneShape({ z }: { z: Pick<HazardZoneDTO, 'polygon' | 'name' | 'severity' | 'active'> }) {
  const color = z.severity >= 4 ? COLORS.critical : z.severity >= 3 ? COLORS.high : COLORS.medium;
  return (
    <Polygon positions={toLatLngs(z.polygon)} pathOptions={{ color, weight: 2, fillOpacity: z.active ? 0.14 : 0.04, dashArray: z.active ? undefined : '6 6' }}>
      <Tooltip sticky>
        {z.name} · severity {z.severity}
        {z.active ? '' : ' (inactive)'}
      </Tooltip>
    </Polygon>
  );
}

/** leaflet-draw polygon tool. Calls back with a GeoJSON polygon. */
export function DrawControl({ onCreated }: { onCreated: (p: GeoPolygon) => void }) {
  const map = useMap();
  const cb = useRef(onCreated);
  cb.current = onCreated;
  useEffect(() => {
    const layer = new L.FeatureGroup();
    map.addLayer(layer);
    const control = new L.Control.Draw({
      position: 'topleft',
      draw: { polygon: { allowIntersection: false, shapeOptions: { color: COLORS.accent } }, polyline: false, rectangle: { shapeOptions: { color: COLORS.accent } }, circle: false, circlemarker: false, marker: false },
      edit: { featureGroup: layer, edit: false, remove: false },
    });
    map.addControl(control);
    const handler = (e: L.LeafletEvent) => {
      const created = (e as L.DrawEvents.Created).layer as L.Polygon;
      const geo = created.toGeoJSON().geometry as GeoPolygon;
      cb.current(geo);
    };
    map.on(L.Draw.Event.CREATED, handler);
    return () => {
      map.off(L.Draw.Event.CREATED, handler);
      map.removeControl(control);
      map.removeLayer(layer);
    };
  }, [map]);
  return null;
}

export { Marker };
