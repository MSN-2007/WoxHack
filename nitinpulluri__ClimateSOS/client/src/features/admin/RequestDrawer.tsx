import { useEffect, useState } from 'react';
import { Accessibility, Bot, MapPin, Phone, Send, UserCheck, Zap } from 'lucide-react';
import type { HelpRequestDTO, RequestStatus, VolunteerMatchDTO } from '@shared/types';
import { MEDICAL_LABEL, MOBILITY_LABEL, SOURCE_LABEL, STATUS_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { minutes, phoneDisplay, timeAgo } from '@/lib/format';
import { useAdmin } from '@/store/admin';
import { Badge, Button, Drawer, PriorityBadge, ScoreBars, SkeletonList, StatusBadge, Textarea, Timeline, FilterSelect } from '@/components/ui';

const ADMIN_NEXT: Partial<Record<RequestStatus, RequestStatus[]>> = {
  PENDING: ['CANCELLED'],
  ASSIGNED: ['EN_ROUTE', 'PENDING', 'CANCELLED'],
  EN_ROUTE: ['REACHED', 'PENDING', 'CANCELLED'],
  REACHED: ['EVACUATED', 'SAFE'],
};

/** Everything about one request: profile, why it scores, timeline, top matches, actions. */
export function RequestDrawer() {
  const { openRequestId, openRequest, requests, shelters, upsertRequest } = useAdmin();
  const [detail, setDetail] = useState<HelpRequestDTO | null>(null);
  const [matches, setMatches] = useState<VolunteerMatchDTO[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [shelterId, setShelterId] = useState('');
  const live = requests.find((r) => r.id === openRequestId);

  // Refetch detail (with timeline) and matches whenever the live copy changes.
  useEffect(() => {
    if (!openRequestId) return setDetail(null);
    api.get<HelpRequestDTO>(`/requests/${openRequestId}`).then(setDetail).catch((e) => notify.error(e));
    api.get<VolunteerMatchDTO[]>(`/requests/${openRequestId}/matches`).then(setMatches).catch(() => setMatches([]));
  }, [openRequestId, live?.updatedAt, live?.status]);

  const r = detail;
  const run = async (key: string, fn: () => Promise<HelpRequestDTO>, ok: string) => {
    setBusy(key);
    try {
      const res = await fn();
      upsertRequest(res);
      setDetail(res);
      notify.success(ok);
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };
  const assign = (volunteerId?: string) => run(volunteerId ?? 'auto', () => api.post(`/requests/${r!.id}/assign`, volunteerId ? { volunteerId } : {}), 'Volunteer assigned');
  const setStatus = (status: RequestStatus) =>
    run(status, () => api.post(`/requests/${r!.id}/status`, { status, shelterId: status === 'EVACUATED' ? shelterId : undefined }), `Marked ${STATUS_LABEL[status].toLowerCase()}`);

  const p = r?.profile;
  return (
    <Drawer
      open={!!openRequestId}
      onClose={() => openRequest(null)}
      title={r ? <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-bold">{r.profile.fullName}</h2><PriorityBadge level={r.priorityLevel} score={r.priorityScore} /></div><div className="mt-1 flex flex-wrap gap-2 text-xs text-muted"><StatusBadge status={r.status} /> {SOURCE_LABEL[r.source]} · {timeAgo(r.createdAt)}</div></div> : 'Loading…'}
    >
      {!r || !p ? (
        <SkeletonList />
      ) : (
        <div className="space-y-6">
          <section>
            <h3 className="label mb-2">Person</h3>
            <div className="card space-y-1 bg-elevated p-4 text-sm">
              <p><b>{p.age} yrs</b> · {MOBILITY_LABEL[p.mobility]}{p.livesAlone ? ' · Lives alone' : ''}{p.hasVehicle ? ' · Has vehicle' : ' · No vehicle'}</p>
              {p.medicalDependencies.length > 0 && <p>Medical: {p.medicalDependencies.map((m) => MEDICAL_LABEL[m]).join(', ')}</p>}
              <p className="flex items-start gap-1 text-muted"><MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p.address}</p>
              {p.notes && <p className="italic text-muted">“{p.notes}”</p>}
              <div className="flex flex-wrap gap-2 pt-2">
                {p.phone && <a className="inline-flex items-center gap-1 rounded-lg bg-low/15 px-2 py-1 font-semibold text-green-400" href={`tel:${p.phone}`}><Phone className="h-3.5 w-3.5" /> {phoneDisplay(p.phone)}</a>}
                {p.emergencyContactPhone && <a className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1" href={`tel:${p.emergencyContactPhone}`}><Phone className="h-3.5 w-3.5" /> {p.emergencyContactName}: {phoneDisplay(p.emergencyContactPhone)}</a>}
                {p.inHazardZones[0] && <Badge color="#DC2626">{p.inHazardZones[0].name}</Badge>}
              </div>
            </div>
          </section>

          <section>
            <h3 className="label mb-2">Why priority {r.priorityScore}</h3>
            <ScoreBars items={r.scoreBreakdown} />
          </section>

          {r.status !== 'REACHED' && ['PENDING', 'ASSIGNED', 'EN_ROUTE'].includes(r.status) && (
            <section>
              <div className="mb-2 flex items-center justify-between">
                <h3 className="label">Best volunteers</h3>
                <Button size="sm" variant="accent" icon={<Bot className="h-4 w-4" />} loading={busy === 'auto'} disabled={!matches?.length} onClick={() => assign()}>Auto-assign</Button>
              </div>
              {r.volunteer && <p className="mb-2 text-sm">Currently: <b>{r.volunteer.name}</b>{r.etaMinutes ? ` · ETA ${r.etaMinutes} min` : ''}</p>}
              {matches === null ? <SkeletonList rows={2} /> : matches.length === 0 ? <p className="rounded-xl bg-white/5 p-3 text-sm text-muted">No available volunteer can take this request (check vehicle needs and availability).</p> : (
                <ol className="space-y-2">
                  {matches.map((m, i) => (
                    <li key={m.volunteer.id} className="card flex items-center gap-3 bg-elevated p-3">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-volunteer font-bold text-white">{i + 1}</span>
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold">{m.volunteer.name} <span className="text-xs text-muted">· ETA {m.etaMinutes} min</span></p>
                        <p className="text-xs text-muted">{m.summary}</p>
                      </div>
                      <Button size="sm" variant={r.assignedVolunteerId === m.volunteer.id ? 'success' : 'secondary'} disabled={r.assignedVolunteerId === m.volunteer.id} loading={busy === m.volunteer.id} icon={<UserCheck className="h-4 w-4" />} onClick={() => assign(m.volunteer.id)}>
                        {r.assignedVolunteerId === m.volunteer.id ? 'Assigned' : 'Assign'}
                      </Button>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          )}

          {ADMIN_NEXT[r.status] && (
            <section>
              <h3 className="label mb-2">Change status</h3>
              {r.status === 'REACHED' && (
                <div className="mb-2">
                  <FilterSelect label="Shelter" value={shelterId} onChange={setShelterId} options={[['', 'Choose…'], ...shelters.map((s) => [s.id, `${s.name} (${s.occupancy}/${s.capacity})${s.accessible ? ' ♿' : ''}`] as [string, string])]} />
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                {ADMIN_NEXT[r.status]!.map((s) => (
                  <Button key={s} size="sm" variant={s === 'CANCELLED' ? 'ghost' : 'outline'} loading={busy === s} disabled={s === 'EVACUATED' && !shelterId} onClick={() => setStatus(s)}>{s === 'PENDING' ? 'Return to queue' : STATUS_LABEL[s]}</Button>
                ))}
              </div>
            </section>
          )}

          {r.responseMinutes !== null && <p className="flex items-center gap-2 text-sm"><Zap className="h-4 w-4 text-accent" /> Response time: <b>{minutes(r.responseMinutes)}</b>{r.shelter && <> · <Accessibility className="h-4 w-4" /> {r.shelter.name}</>}</p>}

          <section>
            <h3 className="label mb-2">Timeline</h3>
            <Timeline events={r.events ?? []} />
            <div className="mt-3 flex gap-2">
              <div className="flex-1"><Textarea label="Add a note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></div>
              <Button aria-label="Add note" icon={<Send className="h-4 w-4" />} disabled={!note.trim()} loading={busy === 'note'} onClick={() => run('note', () => api.post(`/requests/${r.id}/notes`, { message: note }), 'Note added').then(() => setNote(''))} />
            </div>
          </section>
        </div>
      )}
    </Drawer>
  );
}
