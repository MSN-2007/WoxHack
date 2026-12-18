import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { Award, Check, HandHeart, MapPin, Navigation, Settings, Star, X } from 'lucide-react';
import type { HelpRequestDTO } from '@shared/types';
import { googleMapsDirectionsUrl, haversineKm } from '@shared/geo';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { km, timeAgo } from '@/lib/format';
import { PRIORITY_COLOR } from '@/lib/theme';
import { useVolunteer, type VolunteerCtx } from '@/components/layout/VolunteerLayout';
import { AnimatedNumber, Badge, Button, Card, EmptyState, SkeletonList, PriorityBadge, StatusBadge, Tabs, Toggle } from '@/components/ui';
import { needsSummary } from '@/features/volunteer/needs';
import { useVT } from '@/i18n/volunteer';

const BADGES = [
  { at: 1, label: 'badgeFirst', icon: Star },
  { at: 5, label: 'badgeLifeline', icon: HandHeart },
  { at: 10, label: 'badgeHero', icon: Award },
] as const;

function RequestCard({ r, distance, children }: { r: HelpRequestDTO; distance: number; children: React.ReactNode }) {
  const t = useVT();
  return (
    <motion.li layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -30 }} className="card overflow-hidden">
      <div className="h-1.5" style={{ background: PRIORITY_COLOR[r.priorityLevel] }} />
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-lg font-bold">{r.profile.fullName}</h3>
            <p className="flex items-center gap-1 text-sm text-muted"><MapPin className="h-3.5 w-3.5" /> {r.profile.locality ?? r.profile.address} · {km(distance)}</p>
          </div>
          <PriorityBadge level={r.priorityLevel} score={r.priorityScore} label={t.priority(r.priorityLevel)} />
        </div>
        <p className="mt-2 font-medium">{needsSummary(r.profile, t)}</p>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted"><StatusBadge status={r.status} label={t.status(r.status)} /> {timeAgo(r.createdAt)}</div>
        <div className="mt-3 flex flex-wrap gap-2">{children}</div>
      </div>
    </motion.li>
  );
}

export default function VolunteerHome() {
  const ctx = useVolunteer();
  return ctx ? <Home {...ctx} /> : <SkeletonList />;
}

function Home({ overview, reload }: VolunteerCtx) {
  const navigate = useNavigate();
  const t = useVT();
  const { profile, assignments, nearby, completed } = overview;
  const [tab, setTab] = useState<'mine' | 'nearby'>(assignments.length ? 'mine' : 'nearby');
  const [busy, setBusy] = useState<string | null>(null);
  const dist = (r: HelpRequestDTO) => haversineKm(profile.lat, profile.lng, r.profile.lat, r.profile.lng);

  const act = async (key: string, fn: () => Promise<unknown>, ok: string, then?: () => void) => {
    setBusy(key);
    try {
      await fn();
      notify.success(ok);
      await reload();
      then?.();
    } catch (err) {
      notify.error(err);
    } finally {
      setBusy(null);
    }
  };

  const navBtn = (r: HelpRequestDTO) => (
    <a href={googleMapsDirectionsUrl(r.profile.lat, r.profile.lng)} target="_blank" rel="noreferrer" className="flex min-h-[48px] items-center gap-2 rounded-xl border border-line px-4 font-semibold hover:border-primary/50">
      <Navigation className="h-4 w-4 text-primary" /> {t('navigate')}
    </a>
  );

  return (
    <div className="space-y-5">
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-sm text-muted">{t('hi', { name: profile.name.split(' ')[0] })}</p>
            <h1 className="text-xl font-extrabold">{profile.available ? t('available') : t('offDuty')}</h1>
            <p className="text-sm text-muted">{t.vehicle(profile.vehicleType)} · {t('missions', { n: profile.activeAssignmentCount, max: profile.maxCapacity })}</p>
          </div>
          <Toggle big checked={profile.available} label={t('available')} disabled={busy === 'avail'} onChange={(v) => act('avail', () => api.patch('/volunteer/availability', { available: v }), v ? t('youAvailable') : t('youOff'))} />
        </div>
        <div className="mt-4 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-low/10 p-3"><div className="font-display text-2xl font-extrabold text-low"><AnimatedNumber value={profile.completedCount} /></div><div className="text-xs text-muted">{t('peopleHelped')}</div></div>
          <div className="rounded-xl bg-volunteer/10 p-3"><div className="font-display text-2xl font-extrabold text-volunteer"><AnimatedNumber value={assignments.length} /></div><div className="text-xs text-muted">{t('active')}</div></div>
          <div className="rounded-xl bg-accent/10 p-3"><div className="font-display text-2xl font-extrabold text-accent"><AnimatedNumber value={nearby.length} /></div><div className="text-xs text-muted">{t('waitingNearby')}</div></div>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {BADGES.map((b) => (
            <Badge key={b.label} color={profile.completedCount >= b.at ? '#F97316' : '#94A3B8'} icon={<b.icon className="h-3 w-3" />}>{t(b.label)}{profile.completedCount < b.at ? ` (${b.at})` : ''}</Badge>
          ))}
          {profile.skills.map((s) => <Badge key={s} color="#2563EB">{t.skill(s)}</Badge>)}
          <button onClick={() => navigate('/volunteer/setup')} className="inline-flex min-h-[32px] items-center gap-1 rounded-full px-2 text-xs font-semibold text-primary hover:bg-primary-light"><Settings className="h-3 w-3" /> {t('edit')}</button>
        </div>
      </Card>

      <Tabs id="vol-tabs" className="flex w-full [&>button]:flex-1" value={tab} onChange={setTab} options={[{ value: 'mine', label: t('myAssignments', { n: assignments.length }) }, { value: 'nearby', label: t('nearby', { n: nearby.length }) }]} />

      <ul className="space-y-3">
        <AnimatePresence mode="popLayout">
          {tab === 'mine' &&
            assignments.map((r) => (
              <RequestCard key={r.id} r={r} distance={dist(r)}>
                {r.status === 'ASSIGNED' && !r.acceptedAt ? (
                  <>
                    <Button variant="success" size="lg" icon={<Check className="h-5 w-5" />} loading={busy === `acc-${r.id}`} onClick={() => act(`acc-${r.id}`, () => api.post(`/requests/${r.id}/respond`, { accept: true }), t('accepted'), () => navigate(`/volunteer/mission/${r.id}`))}>{t('accept')}</Button>
                    <Button variant="outline" size="lg" icon={<X className="h-5 w-5" />} loading={busy === `dec-${r.id}`} onClick={() => act(`dec-${r.id}`, () => api.post(`/requests/${r.id}/respond`, { accept: false }), t('declined'))}>{t('decline')}</Button>
                  </>
                ) : (
                  <Button size="lg" onClick={() => navigate(`/volunteer/mission/${r.id}`)}>{t('openMission')}</Button>
                )}
                {navBtn(r)}
              </RequestCard>
            ))}
          {tab === 'nearby' &&
            nearby.map((r) => (
              <RequestCard key={r.id} r={r} distance={r.distanceKm}>
                <Button size="lg" icon={<HandHeart className="h-5 w-5" />} disabled={!profile.available} loading={busy === `claim-${r.id}`} onClick={() => act(`claim-${r.id}`, () => api.post(`/requests/${r.id}/claim`), t('helpingName', { name: r.profile.fullName }), () => navigate(`/volunteer/mission/${r.id}`))}>{t('takeThis')}</Button>
                {navBtn(r)}
              </RequestCard>
            ))}
        </AnimatePresence>
      </ul>
      {tab === 'mine' && assignments.length === 0 && (
        <Card><EmptyState icon={<HandHeart className="h-8 w-8" />} title={t('noAssignTitle')} body={t('noAssignBody')} action={<Button onClick={() => setTab('nearby')}>{t('seeWaiting')}</Button>} /></Card>
      )}
      {tab === 'nearby' && nearby.length === 0 && <Card><EmptyState icon={<Check className="h-8 w-8" />} title={t('nobodyTitle')} body={t('nobodyBody')} /></Card>}

      {completed.length > 0 && (
        <Card className="p-4">
          <h2 className="font-bold">{t('youHelped')}</h2>
          <ul className="mt-2 divide-y divide-line">
            {completed.slice(0, 6).map((r) => <li key={r.id} className="flex items-center justify-between gap-2 py-2 text-sm"><span>{r.profile.fullName}</span><StatusBadge status={r.status} label={t.status(r.status)} /></li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}
