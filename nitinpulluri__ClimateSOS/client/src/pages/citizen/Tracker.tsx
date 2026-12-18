import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Navigation, Phone, ShieldCheck } from 'lucide-react';
import type { HelpRequestDTO } from '@shared/types';
import { etaMinutes, haversineKm } from '@shared/geo';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { phoneDisplay, timeAgo } from '@/lib/format';
import { useApi } from '@/hooks/useApi';
import { useSocketEvent } from '@/hooks/useSocket';
import { useNow } from '@/hooks/useNow';
import { useT } from '@/i18n';
import { Button, Card, EmptyState, ErrorState, PriorityBadge, SkeletonList, Stepper, StatusBadge, Timeline } from '@/components/ui';
import { BaseMap, Marker, ShelterMarker, VolunteerMarker, homeIcon } from '@/components/map';

const STEP_INDEX: Record<string, number> = { PENDING: 0, ASSIGNED: 1, EN_ROUTE: 2, REACHED: 3, EVACUATED: 4, SAFE: 4, CANCELLED: 4 };

export default function Tracker() {
  const t = useT();
  const navigate = useNavigate();
  const { id } = useParams();
  useNow(30000);
  const { data, error, loading, reload, setData } = useApi(() => api.get<HelpRequestDTO[]>('/citizen/requests'));
  useSocketEvent('request:updated', () => void reload());
  useSocketEvent('request:assigned', () => void reload());
  useSocketEvent('volunteer:location', (loc) =>
    setData((list) => list?.map((r) => (r.volunteer?.id === loc.volunteerId ? { ...r, volunteer: { ...r.volunteer, lat: loc.lat, lng: loc.lng, locationUpdatedAt: loc.at } } : r)) ?? null),
  );

  const req = useMemo(() => (id ? data?.find((r) => r.id === id) : data?.find((r) => !['EVACUATED', 'SAFE', 'CANCELLED'].includes(r.status))), [data, id]);
  if (loading && !data) return <SkeletonList />;
  if (error && !data) return <ErrorState onRetry={reload} />;
  if (!req) {
    return (
      <Card>
        <EmptyState icon={<ShieldCheck className="h-8 w-8" />} title={t('noActiveRequest')} body={t('noActiveRequestBody')} action={<Button onClick={() => navigate('/citizen')}>{t('home')}</Button>} />
        {data && data.length > 0 && (
          <ul className="border-t border-line p-4">
            <li className="label mb-2">{t('history')}</li>
            {data.slice(0, 5).map((r) => (
              <li key={r.id}><button onClick={() => navigate(`/citizen/track/${r.id}`)} className="flex min-h-[48px] w-full items-center justify-between gap-2 rounded-xl px-2 text-left hover:bg-ink/5"><span>{r.profile.fullName} · {timeAgo(r.createdAt)}</span><StatusBadge status={r.status} /></button></li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  const v = req.volunteer;
  const live = v ? etaMinutes(haversineKm(v.lat, v.lng, req.profile.lat, req.profile.lng)) : null;
  const done = ['EVACUATED', 'SAFE', 'CANCELLED'].includes(req.status);
  const cancel = async () => {
    try {
      await api.post(`/requests/${req.id}/status`, { status: 'SAFE' });
      notify.success(t('requestCancelled'));
      void reload();
    } catch (err) {
      notify.error(err);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold">{t('trackerTitle')}</h1>
          <p className="text-sm text-muted">{req.profile.fullName} · {timeAgo(req.createdAt)}</p>
        </div>
        <PriorityBadge level={req.priorityLevel} score={req.priorityScore} />
      </div>
      <Card className="p-4">
        <Stepper id="tracker" current={STEP_INDEX[req.status]} steps={[t('stepRequested'), t('stepAssigned'), t('stepOnTheWay'), t('stepArrived'), t('stepDone')]} />
        {req.shelter && <p className="mt-3 text-center font-semibold text-low">{t('evacuatedTo', { shelter: req.shelter.name })}</p>}
      </Card>

      {v && !done && (
        <Card className="p-4">
          <div className="label">{t('yourVolunteer')}</div>
          <div className="mt-2 flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-lg font-bold">{v.name}</p>
              {live !== null && <p className="text-sm font-semibold text-volunteer">{t('eta', { min: live })}</p>}
              <p className="text-xs text-muted">{t('liveLocation')} · {t('updated', { ago: timeAgo(v.locationUpdatedAt) })}</p>
            </div>
            <a href={`tel:${v.phone}`} className="flex min-h-[48px] items-center gap-2 rounded-xl bg-low px-4 font-semibold text-white" aria-label={`${t('call')} ${v.name} ${phoneDisplay(v.phone)}`}>
              <Phone className="h-5 w-5" /> {t('call')}
            </a>
          </div>
          <div className="mt-3 h-56 overflow-hidden rounded-xl border border-line">
            <BaseMap center={[req.profile.lat, req.profile.lng]} zoom={14}>
              <Marker position={[req.profile.lat, req.profile.lng]} icon={homeIcon()} />
              <VolunteerMarker v={v} />
              {req.shelter && <ShelterMarker s={req.shelter} />}
            </BaseMap>
          </div>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="mb-3 flex items-center gap-2 font-bold"><Navigation className="h-4 w-4 text-primary" /> {t('timeline')}</h2>
        <Timeline events={req.events ?? []} />
      </Card>

      {!done && req.status !== 'REACHED' && <Button variant="outline" size="lg" className="w-full" icon={<ShieldCheck className="h-5 w-5 text-low" />} onClick={cancel}>{t('cancelRequest')}</Button>}
    </div>
  );
}
