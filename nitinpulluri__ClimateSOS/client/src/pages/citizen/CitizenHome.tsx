import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Accessibility, Bell, CheckCircle2, Clock, HeartPulse, LifeBuoy, MapPin, Navigation, Pencil, Plus, ShieldCheck, Trash2, UserPlus, Zap } from 'lucide-react';
import type { CitizenProfileDTO, HelpRequestDTO } from '@shared/types';
import { googleMapsDirectionsUrl } from '@shared/geo';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { km, timeAgo } from '@/lib/format';
import { occupancyColor, PRIORITY_COLOR } from '@/lib/theme';
import { useT, type I18nKey } from '@/i18n';
import { useCitizen } from '@/components/layout/CitizenLayout';
import { Badge, Button, Card, EmptyState, ErrorState, Modal, PriorityBadge, ProgressBar, Reveal, SkeletonList } from '@/components/ui';
import { SosButton } from '@/features/citizen/SosButton';

function statusKey(p: CitizenProfileDTO): { title: I18nKey; hint?: I18nKey; color: string; icon: typeof ShieldCheck } {
  const r = p.activeRequest;
  if (r) {
    if (r.status === 'PENDING') return { title: p.checkInStatus === 'UNRESPONSIVE' ? 'statusUnresponsive' : 'statusPending', hint: p.checkInStatus === 'UNRESPONSIVE' ? 'statusUnresponsiveHint' : 'statusPendingHint', color: '#EA580C', icon: Clock };
    if (r.status === 'ASSIGNED') return { title: 'statusAssigned', color: '#2563EB', icon: LifeBuoy };
    if (r.status === 'EN_ROUTE') return { title: 'statusEnRoute', color: '#2563EB', icon: Navigation };
    return { title: 'statusReached', color: '#7C3AED', icon: HeartPulse };
  }
  if (p.checkInStatus === 'SAFE') return { title: 'statusSafe', hint: 'statusSafeHint', color: '#16A34A', icon: ShieldCheck };
  return { title: 'statusUnknown', hint: 'statusUnknownHint', color: '#64748B', icon: Bell };
}

export default function CitizenHome() {
  const t = useT();
  const navigate = useNavigate();
  const { overview, loading, error, reload } = useCitizen();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CitizenProfileDTO | null>(null);

  if (loading && !overview) return <SkeletonList rows={4} />;
  if (error && !overview) return <ErrorState onRetry={reload} />;
  if (!overview) return null;

  const { profiles, shelters, alerts } = overview;
  if (profiles.length === 0) {
    return (
      <Card className="mt-6">
        <EmptyState icon={<UserPlus className="h-8 w-8" />} title={t('noPeopleTitle')} body={t('noPeopleBody')} action={<Button size="lg" icon={<Plus className="h-5 w-5" />} onClick={() => navigate('/citizen/register')}>{t('registerNow')}</Button>} />
      </Card>
    );
  }

  const selected = profiles.find((p) => p.id === selectedId) ?? profiles.find((p) => p.activeRequest) ?? profiles[0];
  const st = statusKey(selected);
  const active = selected.activeRequest;
  const shelter = shelters[0];

  const send = async (kind: 'sos' | 'help') => {
    setBusy(kind);
    try {
      const res = await api.post<{ request: HelpRequestDTO }>(`/profiles/${selected.id}/${kind}`, {});
      notify.success(t('sosSent'));
      await reload();
      navigate(`/citizen/track/${res.request.id}`);
    } catch (err) {
      notify.error(err, () => send(kind));
    } finally {
      setBusy(null);
    }
  };
  const markSafe = async () => {
    if (!active) return;
    setBusy('safe');
    try {
      await api.post(`/requests/${active.id}/status`, { status: 'SAFE' });
      notify.success(t('requestCancelled'));
      await reload();
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };
  const remove = async () => {
    if (!confirmDelete) return;
    try {
      await api.del(`/profiles/${confirmDelete.id}`);
      notify.success(`${confirmDelete.fullName} removed`);
      setConfirmDelete(null);
      await reload();
    } catch (err) {
      notify.error(err);
    }
  };

  return (
    <div className="space-y-5">
      {profiles.length > 1 && (
        <div role="tablist" aria-label={t('sosFor')} className="flex gap-2 overflow-x-auto pb-1">
          {profiles.map((p) => (
            <button key={p.id} role="tab" aria-selected={p.id === selected.id} onClick={() => setSelectedId(p.id)} className={`relative min-h-[44px] shrink-0 rounded-full px-4 text-sm font-semibold ${p.id === selected.id ? 'text-white' : 'bg-surface text-ink shadow-soft'}`}>
              {p.id === selected.id && <motion.span layoutId="profile-pill" className="absolute inset-0 rounded-full bg-primary" />}
              <span className="relative">{p.fullName}</span>
            </button>
          ))}
        </div>
      )}

      <motion.section layout className="card overflow-hidden" aria-live="polite">
        <div className="flex items-start gap-4 p-5" style={{ background: `linear-gradient(135deg, ${st.color}1A, transparent)` }}>
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-white" style={{ background: st.color }}>
            <st.icon className="h-7 w-7" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-muted">{selected.fullName}</p>
            <h1 className="text-2xl font-extrabold leading-tight">{t(st.title)}</h1>
            {st.hint && <p className="mt-1 text-sm text-muted">{t(st.hint)}</p>}
            {active && (
              <Button className="mt-3" icon={<Navigation className="h-4 w-4" />} onClick={() => navigate(`/citizen/track/${active.id}`)}>
                {t('viewTracker')}
              </Button>
            )}
          </div>
        </div>
      </motion.section>

      <section className="card p-5" aria-labelledby="sos-h">
        <h2 id="sos-h" className="sr-only">{t('sosTitle')}</h2>
        <SosButton onFire={() => send('sos')} disabled={busy !== null} />
        <div className="mt-4 grid gap-2 sm:grid-cols-2">
          <Button variant="outline" size="lg" icon={<LifeBuoy className="h-5 w-5 text-accent" />} loading={busy === 'help'} disabled={busy !== null || !!active} onClick={() => send('help')}>
            {t('needHelpNow')}
          </Button>
          <Button variant="outline" size="lg" icon={<CheckCircle2 className="h-5 w-5 text-low" />} loading={busy === 'safe'} disabled={busy !== null || !active || active.status === 'REACHED'} onClick={markSafe}>
            {t('imSafeNow')}
          </Button>
        </div>
      </section>

      {shelter && (
        <Reveal>
          <Card className="p-5">
            <div className="label">{t('nearestShelter')}</div>
            <div className="mt-2 flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-shelter/10 text-shelter"><MapPin className="h-5 w-5" /></span>
              <div className="min-w-0 flex-1">
                <h3 className="font-bold">{shelter.name}</h3>
                <p className="text-sm text-muted">{km(shelter.distanceKm)} {t('away')} · {t('spacesLeft', { n: Math.max(0, shelter.capacity - shelter.occupancy) })}</p>
                <ProgressBar className="mt-2" value={shelter.occupancy / shelter.capacity} color={occupancyColor(shelter.occupancy / shelter.capacity)} label="Occupancy" />
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {shelter.accessible && <Badge color="#0F766E" icon={<Accessibility className="h-3 w-3" />}>{t('wheelchairAccess')}</Badge>}
                  {shelter.hasMedicalSupport && <Badge color="#DC2626" icon={<HeartPulse className="h-3 w-3" />}>{t('medicalSupport')}</Badge>}
                  {shelter.hasPowerBackup && <Badge color="#F59E0B" icon={<Zap className="h-3 w-3" />}>{t('powerBackup')}</Badge>}
                </div>
              </div>
            </div>
            <a href={googleMapsDirectionsUrl(shelter.lat, shelter.lng)} target="_blank" rel="noreferrer" className="mt-4 flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-shelter font-semibold text-white transition hover:-translate-y-0.5 hover:brightness-110">
              <Navigation className="h-5 w-5" /> {t('directions')}
            </a>
          </Card>
        </Reveal>
      )}

      <Reveal>
        <section aria-labelledby="people-h">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="people-h" className="text-lg font-bold">{t('peopleYouManage')}</h2>
            <Button size="sm" variant="secondary" icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/citizen/register')}>{t('addPerson')}</Button>
          </div>
          <ul className="space-y-3">
            {profiles.map((p, i) => (
              <motion.li key={p.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.05 }} className="card p-4">
                <div className="flex items-start gap-3">
                  <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full font-display text-lg font-bold text-white" style={{ background: PRIORITY_COLOR[p.vulnerabilityLevel] }}>{p.vulnerabilityScore}</div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold">{p.fullName}</h3>
                    <p className="text-sm text-muted">{p.age} {t('yrs')} · {p.locality ?? p.address}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <PriorityBadge level={p.vulnerabilityLevel} />
                      {p.inHazardZones[0] && <Badge color="#DC2626">{t('insideZone', { zone: p.inHazardZones[0].name })}</Badge>}
                    </div>
                  </div>
                  <div className="flex">
                    <button onClick={() => navigate(`/citizen/profiles/${p.id}/edit`)} aria-label={`${t('edit')} ${p.fullName}`} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-ink/5"><Pencil className="h-4 w-4" /></button>
                    <button onClick={() => setConfirmDelete(p)} aria-label={`${t('delete')} ${p.fullName}`} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-critical/10 hover:text-critical"><Trash2 className="h-4 w-4" /></button>
                  </div>
                </div>
              </motion.li>
            ))}
          </ul>
        </section>
      </Reveal>

      <Reveal>
        <section aria-labelledby="alerts-h" className="card p-5">
          <h2 id="alerts-h" className="flex items-center gap-2 text-lg font-bold"><Bell className="h-5 w-5 text-accent" /> {t('activeAlerts')}</h2>
          {alerts.length === 0 ? (
            <p className="mt-2 text-sm text-muted">{t('noAlerts')}</p>
          ) : (
            <ul className="mt-3 space-y-3">
              {alerts.map((a) => (
                <li key={a.alert.id} className="rounded-xl border border-line p-3">
                  <p className="font-semibold">{a.alert.title}</p>
                  <p className="text-xs text-muted">{a.alert.hazardZoneName} · {timeAgo(a.alert.sentAt)}</p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {a.receipts.map((r) => (
                      <Badge key={r.citizenProfileId} color={r.response === 'SAFE' ? '#16A34A' : r.response === 'NEED_HELP' ? '#DC2626' : '#64748B'}>
                        {r.fullName}: {r.response === 'SAFE' ? t('imSafe') : r.response === 'NEED_HELP' ? t('iNeedHelp') : '—'}
                      </Badge>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </Reveal>

      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title={`${t('delete')} ${confirmDelete?.fullName ?? ''}?`}>
        <p className="text-muted">This removes their registration and any help requests. Responders will no longer see them.</p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => setConfirmDelete(null)}>{t('cancel')}</Button>
          <Button variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={remove}>{t('delete')}</Button>
        </div>
      </Modal>
    </div>
  );
}
