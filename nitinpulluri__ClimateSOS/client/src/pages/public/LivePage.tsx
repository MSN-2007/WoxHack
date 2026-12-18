import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Accessibility, Baby, BellRing, Crosshair, HeartPulse, LifeBuoy, MapPin, Navigation, Phone, ShieldAlert, ShieldCheck, Siren, Volume2, Wind } from 'lucide-react';
import type { GeoPolygon, GuestStatusDTO, LiveSituationDTO, AlertDTO, Mobility, MedicalDependency } from '@shared/types';
import { googleMapsDirectionsUrl, haversineKm, pointInPolygon } from '@shared/geo';
import { STATUS_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { km, timeAgo } from '@/lib/format';
import { occupancyColor } from '@/lib/theme';
import { playSiren } from '@/lib/siren';
import { speak } from '@/lib/speech';
import { useApi } from '@/hooks/useApi';
import { useGeolocation } from '@/hooks/useGeolocation';
import { useSocketEvent } from '@/hooks/useSocket';
import { usePrefs } from '@/store/prefs';
import { useLiveT } from '@/i18n/live';
import { Badge, Button, Card, ErrorState, Input, PageTransition, ProgressBar, SkeletonList, ToggleCard } from '@/components/ui';
import { BaseMap, HYDERABAD, Marker, Recenter, ShelterMarker, VolunteerMarker, ZoneShape, homeIcon } from '@/components/map';
import { Logo } from '@/components/layout/Logo';
import { LanguageSwitcher } from '@/components/layout/CitizenLayout';

type IncomingAlert = { alert: Omit<AlertDTO, 'counts'>; polygon: GeoPolygon };
const TRACK_KEY = 'climatesos-guest-request';

/**
 * Public, no-login page for EVERYONE: "Am I in danger?", live hazard map,
 * nearest shelters, instant alerts with siren + notification, and one-tap SOS.
 */
export default function LivePage() {
  const lang = usePrefs((s) => s.lang);
  const t = useLiveT();
  const { data, error, reload, setData } = useApi(() => api.get<LiveSituationDTO>('/public/live'));
  const geo = useGeolocation();
  const [pos, setPos] = useState<[number, number] | null>(null);
  const [incoming, setIncoming] = useState<IncomingAlert | null>(null);
  const [notifOn, setNotifOn] = useState(typeof Notification !== 'undefined' && Notification.permission === 'granted');
  const [sosOpen, setSosOpen] = useState(false);
  const [trackId, setTrackId] = useState<string | null>(() => localStorage.getItem(TRACK_KEY));

  const here = pos ?? HYDERABAD;
  const inZones = useMemo(() => (pos && data ? data.zones.filter((z) => pointInPolygon(pos[0], pos[1], z.polygon)) : []), [pos, data]);
  const shelters = useMemo(
    () => (data?.shelters ?? []).map((s) => ({ ...s, distanceKm: haversineKm(here[0], here[1], s.lat, s.lng) })).sort((a, b) => a.distanceKm - b.distanceKm).slice(0, 3),
    [data, here],
  );

  const locate = async () => {
    const p = await geo.locate();
    if (p) setPos([p.lat, p.lng]);
    else notify.info(t('noGps'));
  };

  useSocketEvent('zone:updated', () => void reload());
  useSocketEvent('zone:deleted', () => void reload());
  useSocketEvent('shelter:updated', (s) => setData((d) => d && { ...d, shelters: d.shelters.map((x) => (x.id === s.id ? s : x)) }));
  useSocketEvent('public:alert', (a) => {
    void reload();
    // Everyone hears about the alert; people inside the polygon get the full takeover.
    const affected = !pos || pointInPolygon(pos[0], pos[1], a.polygon);
    if (!affected) return notify.info(t('alertFor', { zone: a.alert.hazardZoneName }), t('outsideZone'));
    setIncoming(a);
    playSiren();
    if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([400, 200, 400, 200, 400]); // browsers block vibration before a tap
    if (notifOn) new Notification(`⚠ ${a.alert.title}`, { body: a.alert.messageEn, tag: a.alert.id });
  });

  const enableAlerts = async () => {
    playSiren(0.4); // unlocks audio on iOS/Android after a user tap
    if (typeof Notification === 'undefined') return notify.info(t('noNotif'));
    const p = await Notification.requestPermission();
    setNotifOn(p === 'granted');
    notify.success(p === 'granted' ? t('alertsOnDevice') : t('alertsOnPage'));
  };

  return (
    <PageTransition className="min-h-screen pb-28">
      <header className="bg-hero text-white">
        <div className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-3">
          <Logo light compact />
          <span className="flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-bold"><span className="h-2 w-2 animate-pulse rounded-full bg-green-400" /> {t('live')}</span>
          <div className="ml-auto"><LanguageSwitcher dark /></div>
        </div>
        <div className="mx-auto max-w-5xl px-4 pb-6 pt-2">
          <h1 className="text-2xl font-extrabold sm:text-3xl">{t('heading')}</h1>
          <p className="mt-1 text-teal-50/85">{t('sub')}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="accent" size="lg" icon={<Crosshair className="h-5 w-5" />} loading={geo.state === 'locating'} onClick={locate}>{t('checkLocation')}</Button>
            <Button variant="secondary" size="lg" icon={<BellRing className="h-5 w-5" />} onClick={enableAlerts}>{notifOn ? t('alertsOn') : t('turnOnAlerts')}</Button>
          </div>
        </div>
      </header>

      <main className="mx-auto grid max-w-5xl gap-4 px-4 pt-4 lg:grid-cols-[1fr_360px]">
        {!data ? (error ? <ErrorState onRetry={reload} /> : <SkeletonList />) : (
          <>
            <div className="space-y-4">
              <AnimatePresence mode="wait">
                {pos && (
                  <motion.div key={inZones.length ? 'danger' : 'ok'} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} className={`card flex items-start gap-3 p-4 ${inZones.length ? 'border-critical bg-critical/5' : 'border-low bg-low/5'}`} role="status">
                    {inZones.length ? <ShieldAlert className="h-8 w-8 shrink-0 text-critical" /> : <ShieldCheck className="h-8 w-8 shrink-0 text-low" />}
                    <div>
                      <p className="text-lg font-bold">{inZones.length ? t('inside', { zone: inZones[0].name }) : t('safeHere')}</p>
                      <p className="text-sm text-muted">{inZones.length ? t('insideHint', { sev: inZones[0].severity }) : t('safeHint')}</p>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              <div className="h-[380px] overflow-hidden rounded-2xl border border-line">
                <BaseMap center={here} zoom={13} onClick={(lat, lng) => setPos([lat, lng])}>
                  {data.zones.map((z) => <ZoneShape key={z.id} z={z} />)}
                  {data.shelters.map((s) => <ShelterMarker key={s.id} s={s} />)}
                  {pos && <><Marker position={pos} icon={homeIcon()} /><Recenter to={pos} /></>}
                </BaseMap>
              </div>
              <p className="text-xs text-muted">{t('tapMapHint')}</p>
              {trackId && <GuestTracker id={trackId} onClear={() => { localStorage.removeItem(TRACK_KEY); setTrackId(null); }} />}
            </div>

            <aside className="space-y-4">
              <Card className="p-4">
                <h2 className="font-bold">{t('nearestShelters')}</h2>
                <ul className="mt-2 space-y-3">
                  {shelters.map((s) => (
                    <li key={s.id}>
                      <div className="flex justify-between gap-2"><span className="font-semibold">{s.name}</span><span className="shrink-0 text-sm text-muted">{km(s.distanceKm)}</span></div>
                      <ProgressBar className="mt-1" value={s.occupancy / s.capacity} color={occupancyColor(s.occupancy / s.capacity)} label={t('occupancy')} />
                      <div className="mt-1 flex flex-wrap items-center gap-1 text-xs text-muted">
                        {t('spaces', { n: s.capacity - s.occupancy })}{s.accessible && <Badge color="#0F766E">♿</Badge>}{s.hasMedicalSupport && <Badge color="#DC2626">{t('medical')}</Badge>}
                        <a className="ml-auto inline-flex min-h-[36px] items-center gap-1 font-semibold text-primary" href={googleMapsDirectionsUrl(s.lat, s.lng)} target="_blank" rel="noreferrer"><Navigation className="h-3.5 w-3.5" /> {t('directions')}</a>
                      </div>
                    </li>
                  ))}
                </ul>
              </Card>
              <Card className="p-4">
                <h2 className="font-bold">{t('activeAlerts')}</h2>
                {data.alerts.length === 0 ? <p className="mt-1 text-sm text-muted">{t('noAlerts')}</p> : (
                  <ul className="mt-2 space-y-2">
                    {data.alerts.slice(0, 4).map((a) => (
                      <li key={a.id} className="rounded-xl border border-line p-3">
                        <p className="font-semibold">{a.title}</p>
                        <p className="text-xs text-muted">{a.hazardZoneName} · {timeAgo(a.sentAt)}</p>
                        <p className="mt-1 text-sm">{{ en: a.messageEn, te: a.messageTe, hi: a.messageHi }[lang]}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card className="p-4 text-sm">
                <p className="font-semibold">{t('careTitle')}</p>
                <p className="mt-1 text-muted">{t('careBody')}</p>
                <Link to="/register?role=CITIZEN" className="mt-3 inline-flex min-h-[44px] items-center font-semibold text-primary">{t('careCta')}</Link>
              </Card>
            </aside>
          </>
        )}
      </main>

      <div className="fixed inset-x-0 bottom-0 z-[600] border-t border-line bg-surface/95 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur">
        <div className="mx-auto max-w-5xl">
          <Button size="xl" variant="danger" className="w-full animate-heartbeat" icon={<Siren className="h-7 w-7" />} onClick={() => setSosOpen(true)}>{t('getHelp')}</Button>
        </div>
      </div>

      <GuestSos open={sosOpen} onClose={() => setSosOpen(false)} pos={pos} setPos={setPos} zones={data?.zones ?? []} locate={locate} onSent={(id) => { localStorage.setItem(TRACK_KEY, id); setTrackId(id); setSosOpen(false); }} />

      {incoming && (
        <div className="fixed inset-0 z-[2000] flex flex-col items-center justify-center bg-critical p-6 text-center text-white" role="alertdialog" aria-modal="true">
          <ShieldAlert className="h-16 w-16 animate-pulse" />
          <p className="mt-3 text-sm font-bold uppercase tracking-wider">{t('emergency')} · {incoming.alert.hazardZoneName}</p>
          <h2 className="mt-2 text-3xl font-extrabold">{incoming.alert.title}</h2>
          <p className="mt-3 max-w-md text-lg">{{ en: incoming.alert.messageEn, te: incoming.alert.messageTe, hi: incoming.alert.messageHi }[lang]}</p>
          <div className="mt-6 grid w-full max-w-sm gap-3">
            <Button size="xl" variant="secondary" icon={<Volume2 className="h-6 w-6" />} onClick={async () => { const used = await speak({ en: `${incoming.alert.title}. ${incoming.alert.messageEn}`, te: incoming.alert.messageTe, hi: incoming.alert.messageHi }, lang); if (!used) notify.info(t('noSpeech')); else if (used !== lang) notify.info(t('voiceFallback')); }}>{t('readAloud')}</Button>
            <Button size="xl" variant="danger" className="border-2 border-white" icon={<LifeBuoy className="h-6 w-6" />} onClick={() => { setIncoming(null); setSosOpen(true); }}>{t('needHelp')}</Button>
            <Button size="lg" variant="ghost" className="text-white hover:bg-white/10" onClick={() => setIncoming(null)}>{t('imSafe')}</Button>
          </div>
        </div>
      )}
    </PageTransition>
  );
}

const NEEDS: { key: 'elderly' | 'wheelchair' | 'oxygen' | 'pregnant' | 'baby'; icon: typeof Wind; mobility?: Mobility; med?: MedicalDependency; pregnant?: boolean; kids?: boolean; elderly?: boolean }[] = [
  { key: 'elderly', icon: HeartPulse, elderly: true },
  { key: 'wheelchair', icon: Accessibility, mobility: 'WHEELCHAIR' },
  { key: 'oxygen', icon: Wind, med: 'OXYGEN' },
  { key: 'pregnant', icon: HeartPulse, pregnant: true },
  { key: 'baby', icon: Baby, kids: true },
];

function GuestSos({ open, onClose, pos, setPos, zones, locate, onSent }: { open: boolean; onClose: () => void; pos: [number, number] | null; setPos: (p: [number, number]) => void; zones: LiveSituationDTO['zones']; locate: () => void; onSent: (id: string) => void }) {
  const t = useLiveT();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [needs, setNeeds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  useEffect(() => { if (open && !pos) locate(); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!open) return null;
  const has = (k: string) => needs.includes(k);
  const send = async () => {
    if (!pos) return notify.info(t('needLocation'));
    setSending(true);
    try {
      const res = await api.post<{ requestId: string }>('/public/sos', {
        name, phone, lat: pos[0], lng: pos[1],
        age: has('elderly') ? 78 : undefined,
        mobility: has('wheelchair') ? 'WHEELCHAIR' : undefined,
        medicalDependencies: has('oxygen') ? ['OXYGEN'] : undefined,
        pregnant: has('pregnant') || undefined,
        childrenUnder5Count: has('baby') ? 1 : undefined,
      });
      notify.success(t('sent'), t('sentHint'));
      onSent(res.requestId);
    } catch (err) {
      notify.error(err, send);
    } finally {
      setSending(false);
    }
  };
  return (
    <div className="fixed inset-0 z-[1500] flex items-end justify-center bg-slate-950/50 backdrop-blur-sm sm:items-center" onClick={onClose}>
      <motion.div initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="card max-h-[92vh] w-full max-w-md overflow-y-auto rounded-b-none p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="sos-title">
        <h2 id="sos-title" className="flex items-center gap-2 text-xl font-extrabold"><Siren className="h-6 w-6 text-critical" /> {t('getHelp')}</h2>
        <p className="mt-1 text-sm text-muted">{t('sosSub')}</p>
        <div className="mt-4 space-y-3">
          <Input label={t('personName')} value={name} onChange={(e) => setName(e.target.value)} />
          <Input label={t('phone')} inputMode="numeric" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />
          <p className="label pt-1">{t('tapApplies')}</p>
          <div className="grid gap-2">
            {NEEDS.map((n) => <ToggleCard key={n.key} selected={has(n.key)} onClick={() => setNeeds(has(n.key) ? needs.filter((x) => x !== n.key) : [...needs, n.key])} icon={<n.icon className="h-5 w-5" />} title={t(n.key)} color="#DC2626" />)}
          </div>
          <p className="flex items-center gap-1 text-xs text-muted"><MapPin className="h-3.5 w-3.5" /> {pos ? `${t('location')}: ${pos[0].toFixed(4)}, ${pos[1].toFixed(4)}` : t('waitingLocation')}</p>
          <div className="h-44 overflow-hidden rounded-xl border border-line">
            <BaseMap center={pos ?? HYDERABAD} zoom={14} onClick={(lat, lng) => setPos([lat, lng])}>
              {zones.map((z) => <ZoneShape key={z.id} z={z} />)}
              {pos && <><Marker position={pos} icon={homeIcon()} /><Recenter to={pos} /></>}
            </BaseMap>
          </div>
        </div>
        <div className="mt-5 grid gap-2">
          <Button size="xl" variant="danger" loading={sending} disabled={name.trim().length < 2 || !/^[6-9]\d{9}$/.test(phone)} onClick={send}>{t('sendSos')}</Button>
          <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
        </div>
      </motion.div>
    </div>
  );
}

/** Guests have no socket room, so the tracker polls every 10 s. */
function GuestTracker({ id, onClear }: { id: string; onClear: () => void }) {
  const t = useLiveT();
  const { data, reload } = useApi(() => api.get<GuestStatusDTO>(`/public/requests/${id}`), [id]);
  useEffect(() => {
    const t = setInterval(() => void reload(), 10000);
    return () => clearInterval(t);
  }, [reload]);
  if (!data) return null;
  return (
    <Card className="border-critical/40 p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold">{t('yourRequest')}</h2>
        <Badge color={data.resolved ? '#16A34A' : '#EA580C'}>{STATUS_LABEL[data.status]}</Badge>
      </div>
      {data.volunteer ? (
        <div className="mt-2 flex items-center gap-3">
          <p className="flex-1 text-sm">{t('helping', { name: data.volunteer.name })}{data.etaMinutes ? ` · ${t('aboutMin', { n: data.etaMinutes })}` : ''}{data.shelter ? ` · ${t('takenTo', { shelter: data.shelter })}` : ''}</p>
          <a href={`tel:${data.volunteer.phone}`} className="flex min-h-[44px] items-center gap-1 rounded-xl bg-low px-3 font-semibold text-white"><Phone className="h-4 w-4" /> {t('call')}</a>
        </div>
      ) : <p className="mt-2 text-sm text-muted">{t('finding')}</p>}
      {data.volunteer && !data.resolved && <div className="mt-3 h-40 overflow-hidden rounded-xl"><BaseMap center={[data.volunteer.lat, data.volunteer.lng]} zoom={14}><VolunteerMarker v={{ id: 'v', name: data.volunteer.name, lat: data.volunteer.lat, lng: data.volunteer.lng, available: true, activeAssignmentCount: 1 }} /></BaseMap></div>}
      {data.resolved && <Button variant="ghost" size="sm" className="mt-2" onClick={onClear}>{t('dismiss')}</Button>}
    </Card>
  );
}
