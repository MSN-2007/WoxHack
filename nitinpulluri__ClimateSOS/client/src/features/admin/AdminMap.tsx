import { useState } from 'react';
import MarkerClusterGroup from 'react-leaflet-cluster';
import L from 'leaflet';
import type { GeoPolygon } from '@shared/types';
import { useAdmin, isActive } from '@/store/admin';
import { BaseMap, DrawControl, RequestMarker, ShelterMarker, VolunteerMarker, ZoneShape } from '@/components/map';
import { cn } from '@/lib/cn';

const LAYERS = [
  ['requests', 'Requests', '#DC2626'],
  ['volunteers', 'Volunteers', '#2563EB'],
  ['shelters', 'Shelters', '#7C3AED'],
  ['zones', 'Hazard zones', '#F97316'],
] as const;
type Layer = (typeof LAYERS)[number][0];

const clusterIcon = (cluster: { getChildCount: () => number }) => {
  const n = cluster.getChildCount();
  const size = n < 10 ? 36 : 44;
  return L.divIcon({ html: `<div class="marker-cluster-custom" style="width:${size}px;height:${size}px;background:rgba(234,88,12,.9)">${n}</div>`, className: 'sos-marker', iconSize: [size, size] });
};

/** Control-room map: toggleable layers, clustering, click-to-open drawer, optional draw tool. */
export function AdminMap({ onDraw, className }: { onDraw?: (p: GeoPolygon) => void; className?: string }) {
  const { requests, volunteers, shelters, zones, openRequest, openRequestId } = useAdmin();
  const [on, setOn] = useState<Record<Layer, boolean>>({ requests: true, volunteers: true, shelters: true, zones: true });
  const active = requests.filter(isActive);

  return (
    <div className={cn('relative overflow-hidden rounded-2xl border border-line', className)}>
      <BaseMap zoom={13}>
        {on.zones && zones.map((z) => <ZoneShape key={z.id} z={z} />)}
        {on.shelters && shelters.map((s) => <ShelterMarker key={s.id} s={s} />)}
        {on.requests && (
          <MarkerClusterGroup chunkedLoading maxClusterRadius={35} iconCreateFunction={clusterIcon} disableClusteringAtZoom={15}>
            {active.map((r) => <RequestMarker key={r.id} r={r} selected={r.id === openRequestId} onClick={() => openRequest(r.id)} />)}
          </MarkerClusterGroup>
        )}
        {on.volunteers && volunteers.map((v) => <VolunteerMarker key={v.id} v={v} />)}
        {onDraw && <DrawControl onCreated={onDraw} />}
      </BaseMap>
      <div className="glass absolute right-3 top-3 z-[450] rounded-2xl p-2" role="group" aria-label="Map layers">
        {LAYERS.map(([k, label, color]) => (
          <label key={k} className="flex min-h-[36px] cursor-pointer items-center gap-2 rounded-lg px-2 text-sm font-semibold hover:bg-white/5">
            <input type="checkbox" checked={on[k]} onChange={() => setOn({ ...on, [k]: !on[k] })} className="h-4 w-4 accent-teal-600" />
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: color }} aria-hidden /> {label}
          </label>
        ))}
      </div>
      <div className="glass absolute bottom-3 left-3 z-[450] flex flex-wrap gap-3 rounded-xl px-3 py-2 text-xs font-semibold">
        {(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW'] as const).map((l) => (
          <span key={l} className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ background: { CRITICAL: '#DC2626', HIGH: '#EA580C', MEDIUM: '#F59E0B', LOW: '#16A34A' }[l] }} />{l[0] + l.slice(1).toLowerCase()} {active.filter((r) => r.priorityLevel === l).length}</span>
        ))}
      </div>
    </div>
  );
}
