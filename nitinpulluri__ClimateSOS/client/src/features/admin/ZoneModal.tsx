import { useState } from 'react';
import { HAZARD_TYPES, type GeoPolygon, type HazardType, type HazardZoneDTO } from '@shared/types';
import { HAZARD_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { Button, Input, Modal, Select } from '@/components/ui';

/** Name and rate a freshly drawn polygon, then save it as a hazard zone. */
export function ZoneModal({ polygon, onClose }: { polygon: GeoPolygon | null; onClose: (z?: HazardZoneDTO) => void }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<HazardType>('FLOOD');
  const [severity, setSeverity] = useState(4);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!polygon) return;
    setSaving(true);
    try {
      const z = await api.post<HazardZoneDTO>('/zones', { name: name || `${HAZARD_LABEL[type]} zone`, type, severity, polygon });
      notify.success(`Zone created — ${z.peopleInside} registered people inside`);
      setName('');
      onClose(z);
    } catch (err) {
      notify.error(err);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal open={!!polygon} onClose={() => onClose()} title="New hazard zone">
      <div className="space-y-3">
        <Input label="Zone name" value={name} onChange={(e) => setName(e.target.value)} placeholder=" " />
        <Select label="Hazard type" value={type} onChange={(e) => setType(e.target.value as HazardType)}>
          {HAZARD_TYPES.map((t) => <option key={t} value={t}>{HAZARD_LABEL[t]}</option>)}
        </Select>
        <div>
          <span className="label">Severity: {severity}</span>
          <input type="range" min={1} max={5} value={severity} onChange={(e) => setSeverity(+e.target.value)} className="mt-2 w-full accent-orange-500" aria-label="Severity" />
        </div>
      </div>
      <div className="mt-6 flex justify-end gap-2">
        <Button variant="ghost" onClick={() => onClose()}>Cancel</Button>
        <Button loading={saving} onClick={save}>Create zone</Button>
      </div>
    </Modal>
  );
}
