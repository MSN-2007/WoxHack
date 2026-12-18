import { useState } from 'react';
import { Accessibility, HeartPulse, House, Pencil, Plus, Trash2, Zap } from 'lucide-react';
import type { ShelterDTO } from '@shared/types';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { occupancyColor } from '@/lib/theme';
import { useAdmin } from '@/store/admin';
import { Badge, Button, EmptyState, Input, Modal, ProgressBar, ToggleCard } from '@/components/ui';
import { BaseMap, HYDERABAD, Marker, homeIcon } from '@/components/map';

type Draft = Omit<ShelterDTO, 'id' | 'distanceKm'> & { id?: string };
const blank: Draft = { name: '', address: '', lat: HYDERABAD[0], lng: HYDERABAD[1], capacity: 100, occupancy: 0, accessible: false, hasMedicalSupport: false, hasPowerBackup: false };

export default function SheltersPage() {
  const shelters = useAdmin((s) => s.shelters);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [del, setDel] = useState<ShelterDTO | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    const { id, ...body } = draft;
    try {
      await (id ? api.put(`/shelters/${id}`, body) : api.post('/shelters', body));
      notify.success(id ? 'Shelter updated' : 'Shelter added');
      setDraft(null);
    } catch (err) {
      notify.error(err);
    } finally {
      setSaving(false);
    }
  };
  const remove = async () => {
    if (!del) return;
    try {
      await api.del(`/shelters/${del.id}`);
      notify.success(`${del.name} removed`);
      setDel(null);
    } catch (err) {
      notify.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end"><Button icon={<Plus className="h-4 w-4" />} onClick={() => setDraft(blank)}>Add shelter</Button></div>
      {!shelters.length ? <div className="card"><EmptyState icon={<House className="h-7 w-7" />} title="No shelters" body="Add schools and community halls that can take evacuees." action={<Button onClick={() => setDraft(blank)}>Add shelter</Button>} /></div> : (
        <ul className="grid gap-3 md:grid-cols-2 2xl:grid-cols-3">
          {shelters.map((s) => {
            const ratio = s.occupancy / s.capacity;
            return (
              <li key={s.id} className="card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div><p className="font-semibold">{s.name}</p><p className="text-xs text-muted">{s.address}</p></div>
                  <div className="flex">
                    <button aria-label={`Edit ${s.name}`} onClick={() => setDraft(s)} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-white/5"><Pencil className="h-4 w-4" /></button>
                    <button aria-label={`Delete ${s.name}`} onClick={() => setDel(s)} className="grid h-10 w-10 place-items-center rounded-xl text-muted hover:bg-critical/15 hover:text-red-400"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
                <div className="mt-3 flex justify-between text-sm"><span>{s.occupancy} / {s.capacity}</span><span style={{ color: occupancyColor(ratio) }} className="font-bold">{Math.round(ratio * 100)}%</span></div>
                <ProgressBar className="mt-1" value={ratio} color={occupancyColor(ratio)} label="Occupancy" />
                <div className="mt-3 flex flex-wrap gap-1">
                  {s.accessible && <Badge color="#2DD4BF" icon={<Accessibility className="h-3 w-3" />}>Accessible</Badge>}
                  {s.hasMedicalSupport && <Badge color="#F87171" icon={<HeartPulse className="h-3 w-3" />}>Medical</Badge>}
                  {s.hasPowerBackup && <Badge color="#FBBF24" icon={<Zap className="h-3 w-3" />}>Power backup</Badge>}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?.id ? 'Edit shelter' : 'Add shelter'} className="max-w-xl">
        {draft && (
          <div className="space-y-3">
            <Input label="Name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <Input label="Address" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input label="Capacity" type="number" min={1} value={draft.capacity} onChange={(e) => setDraft({ ...draft, capacity: +e.target.value })} />
              <Input label="Occupancy" type="number" min={0} value={draft.occupancy} onChange={(e) => setDraft({ ...draft, occupancy: +e.target.value })} />
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <ToggleCard selected={draft.accessible} onClick={() => setDraft({ ...draft, accessible: !draft.accessible })} icon={<Accessibility className="h-5 w-5" />} title="Accessible" />
              <ToggleCard selected={draft.hasMedicalSupport} onClick={() => setDraft({ ...draft, hasMedicalSupport: !draft.hasMedicalSupport })} icon={<HeartPulse className="h-5 w-5" />} title="Medical" color="#DC2626" />
              <ToggleCard selected={draft.hasPowerBackup} onClick={() => setDraft({ ...draft, hasPowerBackup: !draft.hasPowerBackup })} icon={<Zap className="h-5 w-5" />} title="Power" color="#F59E0B" />
            </div>
            <p className="text-xs text-muted">Tap the map to set the location.</p>
            <div className="h-48 overflow-hidden rounded-xl border border-line">
              <BaseMap center={[draft.lat, draft.lng]} onClick={(lat, lng) => setDraft({ ...draft, lat, lng })}><Marker position={[draft.lat, draft.lng]} icon={homeIcon()} /></BaseMap>
            </div>
            <div className="flex justify-end gap-2 pt-2"><Button variant="ghost" onClick={() => setDraft(null)}>Cancel</Button><Button loading={saving} onClick={save}>Save</Button></div>
          </div>
        )}
      </Modal>
      <Modal open={!!del} onClose={() => setDel(null)} title={`Delete ${del?.name}?`}>
        <p className="text-muted">Requests evacuated here keep their history.</p>
        <div className="mt-6 flex justify-end gap-2"><Button variant="ghost" onClick={() => setDel(null)}>Cancel</Button><Button variant="danger" onClick={remove}>Delete</Button></div>
      </Modal>
    </div>
  );
}
