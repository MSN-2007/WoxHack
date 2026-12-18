import { useState } from 'react';
import type { GeoPolygon } from '@shared/types';
import { AdminMap } from '@/features/admin/AdminMap';
import { ZoneModal } from '@/features/admin/ZoneModal';

export default function LiveMapPage() {
  const [drawn, setDrawn] = useState<GeoPolygon | null>(null);
  return (
    <div>
      <p className="mb-3 text-sm text-muted">Click a marker to open the request. Use the polygon tool (top-left) to draw a new hazard zone.</p>
      <AdminMap className="h-[calc(100vh-170px)] min-h-[480px]" onDraw={setDrawn} />
      <ZoneModal polygon={drawn} onClose={() => setDrawn(null)} />
    </div>
  );
}
