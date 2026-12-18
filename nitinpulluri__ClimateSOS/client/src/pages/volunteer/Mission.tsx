import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Home, MapPinned, Navigation, Phone, Radio, Send, Truck } from 'lucide-react';
import type { RequestStatus } from '@shared/types';
import { googleMapsDirectionsUrl, haversineKm } from '@shared/geo';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { km, phoneDisplay } from '@/lib/format';
import { occupancyColor } from '@/lib/theme';
import { useVolunteer, type VolunteerCtx } from '@/components/layout/VolunteerLayout';
import { Badge, Button, Card, EmptyState, SkeletonList, PriorityBadge, ProgressBar, ScoreBars, Stepper, Textarea, Timeline } from '@/components/ui';
import { BaseMap, Marker, ShelterMarker, VolunteerMarker, homeIcon } from '@/components/map';
import { needsSummary } from '@/features/volunteer/needs';
import { useVT } from '@/i18n/volunteer';

const LOCATION_PING_MS = 15000;
const STEP: Record<string, number> = { ASSIGNED: 0, EN_ROUTE: 1, REACHED: 2, EVACUATED: 3, SAFE: 3 };

export default function Mission() {
  const ctx = useVolunteer();
  return ctx ? <MissionView {...ctx} /> : <SkeletonList />;
}

function MissionView({ overview, reload }: VolunteerCtx) {
  const { id } = useParams();
  const navigate = useNavigate();
  const t = useVT();
  const r = overview.assignments.find((a) => a.id === id) ?? overview.completed.find((a) => a.id === id);
  const [shelterId, setShelterId] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [me, setMe] = useState<[number, number]>([overview.profile.lat, overview.profile.lng]);
  const active = r && ['ASSIGNED', 'EN_ROUTE', 'REACHED'].includes(r.status);

  // Share live location every 15 s while the mission is active.
  useEffect(() => {
    if (!active || !('geolocation' in navigator)) return;
    const ping = () =>
      navigator.geolocation.getCurrentPosition(
        (p) => {
          setMe([p.coords.latitude, p.coords.longitude]);
          api.post('/volunteer/location', { lat: p.coords.latitude, lng: p.coords.longitude }).catch(() => undefined);
        },
        () => undefined,
        { enableHighAccuracy: true, timeout: 10000 },
      );
    ping();
    const t = setInterval(ping, LOCATION_PING_MS);
    return () => clearInterval(t);
  }, [active]);

  if (!r) return <Card><EmptyState icon={<Radio className="h-8 w-8" />} title={t('notFound')} body={t('notFoundBody')} action={<Button onClick={() => navigate('/volunteer')}>{t('back')}</Button>} /></Card>;

  const move = async (status: RequestStatus) => {
    setBusy(status);
    try {
      await api.post(`/requests/${r.id}/status`, { status, shelterId: status === 'EVACUATED' ? shelterId : undefined, note: note || undefined });
      setNote('');
      notify.success(status === 'EN_ROUTE' ? t('onWayToast') : status === 'REACHED' ? t('reachedToast') : t('doneToast'));
      await reload();
      if (status === 'EVACUATED' || status === 'SAFE') navigate('/volunteer');
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    setBusy('note');
    try {
      await api.post(`/requests/${r.id}/notes`, { message: note });
      setNote('');
      notify.success(t('noteAdded'));
      await reload();
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };
  /** Pretend the volunteer moves toward the person — handy indoors where GPS barely changes. */
  const stepCloser = () => {
    const next: [number, number] = [me[0] + (r.profile.lat - me[0]) * 0.35, me[1] + (r.profile.lng - me[1]) * 0.35];
    setMe(next);
    api.post('/volunteer/location', { lat: next[0], lng: next[1] }).catch((err) => notify.error(err));
  };

  const shelters = [...overview.shelters].sort((a, b) => Number(b.accessible && r.profile.mobility !== 'INDEPENDENT') - Number(a.accessible && r.profile.mobility !== 'INDEPENDENT'));

  return (
    <div className="space-y-4">
      <button onClick={() => navigate('/volunteer')} className="flex min-h-[44px] items-center gap-1 font-semibold text-primary"><ArrowLeft className="h-4 w-4" /> {t('allAssignments')}</button>
      <Card className="p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-2xl font-extrabold">{r.profile.fullName}</h1>
            <p className="text-muted">{r.profile.address}</p>
          </div>
          <PriorityBadge level={r.priorityLevel} score={r.priorityScore} label={t.priority(r.priorityLevel)} />
        </div>
        <p className="mt-3 rounded-xl bg-accent/10 p-3 font-semibold text-ink">{needsSummary(r.profile, t)}</p>
        {r.profile.notes && <p className="mt-2 text-sm text-muted">“{r.profile.notes}”</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {r.profile.phone && <a href={`tel:${r.profile.phone}`} className="flex min-h-[48px] items-center gap-2 rounded-xl bg-low px-4 font-semibold text-white"><Phone className="h-4 w-4" /> {t('call', { n: phoneDisplay(r.profile.phone) })}</a>}
          {r.profile.emergencyContactPhone && <a href={`tel:${r.profile.emergencyContactPhone}`} className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-4 font-semibold"><Phone className="h-4 w-4" /> {r.profile.emergencyContactName ?? t('contact')}</a>}
          <a href={googleMapsDirectionsUrl(r.profile.lat, r.profile.lng)} target="_blank" rel="noreferrer" className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-4 font-semibold"><Navigation className="h-4 w-4 text-primary" /> {t('navigate')} · {km(haversineKm(me[0], me[1], r.profile.lat, r.profile.lng))}</a>
        </div>
      </Card>

      <Card className="p-4">
        <Stepper id="mission" current={STEP[r.status] ?? 0} steps={[t('stepAccepted'), t('stepOnWay'), t('stepReached'), t('stepSafe')]} />
        {active && (
          <div className="mt-5 space-y-3">
            {r.status === 'ASSIGNED' && <Button size="xl" className="w-full" icon={<Truck className="h-6 w-6" />} loading={busy === 'EN_ROUTE'} onClick={() => move('EN_ROUTE')}>{t('startOnWay')}</Button>}
            {r.status === 'EN_ROUTE' && <Button size="xl" variant="accent" className="w-full" icon={<MapPinned className="h-6 w-6" />} loading={busy === 'REACHED'} onClick={() => move('REACHED')}>{t('reachedName', { name: r.profile.fullName.split(' ')[0] })}</Button>}
            {r.status === 'REACHED' && (
              <>
                <h2 className="font-bold">{t('toShelter')}</h2>
                <div className="space-y-2" role="radiogroup" aria-label="Shelter">
                  {shelters.map((s) => {
                    const full = s.occupancy >= s.capacity;
                    return (
                      <button key={s.id} role="radio" aria-checked={shelterId === s.id} disabled={full} onClick={() => setShelterId(s.id)} className={`w-full rounded-xl border-2 p-3 text-left transition disabled:opacity-40 ${shelterId === s.id ? 'border-shelter bg-shelter/5' : 'border-line'}`}>
                        <div className="flex justify-between gap-2"><span className="font-semibold">{s.name}</span><span className="text-sm text-muted">{km(s.distanceKm)}</span></div>
                        <ProgressBar className="mt-2" value={s.occupancy / s.capacity} color={occupancyColor(s.occupancy / s.capacity)} />
                        <div className="mt-1 flex flex-wrap gap-1 text-xs text-muted">{s.occupancy}/{s.capacity}{s.accessible && <Badge color="#0F766E">{t('accessible')}</Badge>}{s.hasMedicalSupport && <Badge color="#DC2626">{t('medical')}</Badge>}</div>
                      </button>
                    );
                  })}
                </div>
                <Button size="xl" className="w-full" icon={<Home className="h-6 w-6" />} disabled={!shelterId} loading={busy === 'EVACUATED'} onClick={() => move('EVACUATED')}>{t('evacuated')}</Button>
                <Button size="lg" variant="success" className="w-full" icon={<CheckCircle2 className="h-5 w-5" />} loading={busy === 'SAFE'} onClick={() => move('SAFE')}>{t('helpedInPlace')}</Button>
              </>
            )}
            <Textarea label={t('notesLabel')} value={note} onChange={(e) => setNote(e.target.value)} />
            <Button variant="outline" icon={<Send className="h-4 w-4" />} loading={busy === 'note'} disabled={!note.trim()} onClick={addNote}>{t('addNote')}</Button>
          </div>
        )}
      </Card>

      {active && (
        <Card className="p-4">
          <div className="flex items-center justify-between"><h2 className="font-bold">{t('liveLocation')}</h2><span className="flex items-center gap-1 text-xs font-semibold text-low"><span className="h-2 w-2 animate-pulse rounded-full bg-low" /> {t('sharing')}</span></div>
          <div className="mt-3 h-56 overflow-hidden rounded-xl border border-line">
            <BaseMap center={[r.profile.lat, r.profile.lng]} zoom={14}>
              <Marker position={[r.profile.lat, r.profile.lng]} icon={homeIcon()} />
              <VolunteerMarker v={{ ...overview.profile, lat: me[0], lng: me[1] }} label={t('you')} />
              {overview.shelters.slice(0, 3).map((s) => <ShelterMarker key={s.id} s={s} />)}
            </BaseMap>
          </div>
          <Button variant="ghost" size="sm" className="mt-2" onClick={stepCloser}>{t('simulate')}</Button>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="mb-2 font-bold">{t('why')}</h2>
        <ScoreBars items={r.scoreBreakdown} />
        <h2 className="mb-2 mt-5 font-bold">{t('timeline')}</h2>
        <Timeline events={r.events ?? []} />
      </Card>
    </div>
  );
}
