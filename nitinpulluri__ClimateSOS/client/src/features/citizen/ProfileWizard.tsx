import { useEffect, useState } from 'react';
import { useForm, type FieldPath } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AnimatePresence, motion } from 'framer-motion';
import { Accessibility, Baby, BedDouble, Brain, Car, Crosshair, Ear, Eye, Footprints, HeartPulse, Home, Pill, Syringe, User, UserRound, Users, Wind, Droplets, Sparkles } from 'lucide-react';
import type { CitizenProfileDTO, Language, MedicalDependency, Mobility, ScoreItem, PriorityLevel } from '@shared/types';
import { MEDICAL_LABEL, MOBILITY_LABEL } from '@shared/labels';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/toast';
import { useT, LANGUAGE_NAMES } from '@/i18n';
import { useGeolocation } from '@/hooks/useGeolocation';
import { Button, Input, ProgressBar, ScoreBars, Select, Stepper, Textarea, ToggleCard, Chip, PriorityBadge } from '@/components/ui';
import { BaseMap, HYDERABAD, Marker, Recenter, homeIcon } from '@/components/map';

const phoneOpt = z.string().trim().refine((v) => v === '' || /^[6-9]\d{9}$/.test(v), 'Enter a 10-digit mobile number');
export const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter a name'),
  age: z.coerce.number({ invalid_type_error: 'Enter an age' }).int().min(0).max(120),
  phone: phoneOpt,
  primaryLanguage: z.enum(['en', 'te', 'hi']),
  lat: z.number(),
  lng: z.number(),
  address: z.string().trim().min(3, 'Please enter an address'),
  locality: z.string().trim(),
  mobility: z.enum(['INDEPENDENT', 'NEEDS_ASSISTANCE', 'WHEELCHAIR', 'BEDRIDDEN']),
  medicalDependencies: z.array(z.enum(['OXYGEN', 'DIALYSIS', 'INSULIN', 'OTHER'])),
  visualImpairment: z.boolean(),
  hearingImpairment: z.boolean(),
  cognitiveImpairment: z.boolean(),
  pregnant: z.boolean(),
  pregnancyTrimester: z.coerce.number().int().min(1).max(3).nullable(),
  livesAlone: z.boolean(),
  hasVehicle: z.boolean(),
  childrenUnder5Count: z.coerce.number().int().min(0).max(10),
  emergencyContactName: z.string().trim(),
  emergencyContactPhone: phoneOpt,
  notes: z.string().trim().max(500),
});
export type ProfileValues = z.infer<typeof profileSchema>;

export const emptyProfile = (lang: Language): ProfileValues => ({
  fullName: '', age: '' as unknown as number, phone: '', primaryLanguage: lang, lat: HYDERABAD[0], lng: HYDERABAD[1], address: '', locality: '',
  mobility: 'INDEPENDENT', medicalDependencies: [], visualImpairment: false, hearingImpairment: false, cognitiveImpairment: false,
  pregnant: false, pregnancyTrimester: null, livesAlone: false, hasVehicle: false, childrenUnder5Count: 0,
  emergencyContactName: '', emergencyContactPhone: '', notes: '',
});

export const profileToValues = (p: CitizenProfileDTO): ProfileValues => ({
  fullName: p.fullName, age: p.age, phone: p.phone ?? '', primaryLanguage: p.primaryLanguage, lat: p.lat, lng: p.lng, address: p.address, locality: p.locality ?? '',
  mobility: p.mobility, medicalDependencies: p.medicalDependencies, visualImpairment: p.visualImpairment, hearingImpairment: p.hearingImpairment,
  cognitiveImpairment: p.cognitiveImpairment, pregnant: p.pregnant, pregnancyTrimester: p.pregnancyTrimester, livesAlone: p.livesAlone, hasVehicle: p.hasVehicle,
  childrenUnder5Count: p.childrenUnder5Count, emergencyContactName: p.emergencyContactName ?? '', emergencyContactPhone: p.emergencyContactPhone ?? '', notes: p.notes ?? '',
});

const STEP_FIELDS: FieldPath<ProfileValues>[][] = [
  ['fullName', 'age', 'phone', 'primaryLanguage'],
  ['address', 'lat', 'lng'],
  [],
  ['childrenUnder5Count'],
  ['emergencyContactName', 'emergencyContactPhone'],
  [],
];

const MOBILITY_ICON: Record<Mobility, typeof User> = { INDEPENDENT: Footprints, NEEDS_ASSISTANCE: UserRound, WHEELCHAIR: Accessibility, BEDRIDDEN: BedDouble };
const MED_ICON: Record<MedicalDependency, typeof User> = { OXYGEN: Wind, DIALYSIS: Droplets, INSULIN: Syringe, OTHER: Pill };

interface Understood {
  mobility: Mobility; medicalDependencies: MedicalDependency[]; visualImpairment: boolean; hearingImpairment: boolean; cognitiveImpairment: boolean;
  pregnant: boolean; pregnancyTrimester: number | null; livesAlone: boolean; childrenUnder5Count: number;
  summary: string; findings: string[]; source: 'ai' | 'keywords';
}

interface Preview { score: number; level: PriorityLevel; breakdown: ScoreItem[]; zones: string[] }

/**
 * Six-step registration wizard, used by citizens and by the control room
 * ("Register by phone call"). Calls `onSubmit` with server-ready values.
 */
/** `operator`: a control-room operator is entering details for someone who phoned in. */
export function ProfileWizard({ initial, onSubmit, submitLabel, startAt = 0, operator = false }: { initial: ProfileValues; onSubmit: (v: ProfileValues) => Promise<void>; submitLabel?: string; startAt?: number; operator?: boolean }) {
  const t = useT();
  const [step, setStep] = useState(startAt);
  const [dir, setDir] = useState(1);
  const [forSelf, setForSelf] = useState<boolean | null>(startAt > 0 ? false : null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [story, setStory] = useState('');
  const [understood, setUnderstood] = useState<Understood | null>(null);
  const [reading, setReading] = useState(false);
  const geo = useGeolocation();
  const form = useForm<ProfileValues>({ resolver: zodResolver(profileSchema), defaultValues: initial, mode: 'onTouched' });
  const { register, watch, setValue, trigger, formState, handleSubmit, setError } = form;
  const v = watch();
  const e = formState.errors;
  const steps = [t('stepWho'), t('stepLocation'), t('stepHealth'), t('stepHousehold'), t('stepContact'), t('stepReview')];

  // Live score preview on the review step, computed by the same server engine.
  useEffect(() => {
    if (step !== 5) return;
    api.post<Preview>('/profiles/preview-score', toPayload(v)).then(setPreview).catch(() => setPreview(null));
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = async (to: number) => {
    if (to > step) {
      const ok = await trigger(STEP_FIELDS[step]);
      if (!ok) return;
    }
    setDir(to > step ? 1 : -1);
    setStep(to);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const useGps = async () => {
    const pos = await geo.locate();
    if (!pos) return notify.info(t('gpsFailed'));
    setValue('lat', pos.lat);
    setValue('lng', pos.lng);
  };

  const submit = handleSubmit(async (values) => {
    try {
      await onSubmit(values);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        for (const [f, m] of Object.entries(err.fieldErrors)) setError(f as FieldPath<ProfileValues>, { message: m[0] });
        notify.error(err);
        setStep(0);
      } else notify.error(err);
    }
  });

  // Free-text needs: the server reads it (Claude AI, or keywords offline) and we tick the boxes.
  const understand = async () => {
    setReading(true);
    try {
      const r = await api.post<Understood>('/profiles/understand', { text: story });
      setValue('mobility', r.mobility);
      setValue('medicalDependencies', r.medicalDependencies);
      setValue('visualImpairment', r.visualImpairment);
      setValue('hearingImpairment', r.hearingImpairment);
      setValue('cognitiveImpairment', r.cognitiveImpairment);
      setValue('pregnant', r.pregnant);
      setValue('pregnancyTrimester', r.pregnant ? r.pregnancyTrimester : null);
      setValue('livesAlone', r.livesAlone);
      setValue('childrenUnder5Count', Math.min(10, Math.max(0, r.childrenUnder5Count)));
      // Keep the person's own words (and the summary) for the volunteer.
      if (!v.notes.includes(story.trim())) setValue('notes', `${story.trim()}\n— ${r.summary}${v.notes ? `\n${v.notes}` : ''}`.slice(0, 500));
      setUnderstood(r);
    } catch (err) {
      notify.error(err);
    } finally {
      setReading(false);
    }
  };

  const toggleMed = (m: MedicalDependency) =>
    setValue('medicalDependencies', v.medicalDependencies.includes(m) ? v.medicalDependencies.filter((x) => x !== m) : [...v.medicalDependencies, m]);

  return (
    <form onSubmit={(ev) => { ev.preventDefault(); if (step === 5) void submit(); else void go(step + 1); }} noValidate>
      <Stepper steps={steps} current={step} id="wizard" />
      <ProgressBar className="mt-3" value={(step + 1) / steps.length} color="#0F766E" label="Registration progress" />

      <div className="relative mt-6 overflow-hidden">
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div key={step} custom={dir} initial={{ opacity: 0, x: 40 * dir }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -40 * dir }} transition={{ duration: 0.25 }} className="space-y-4">
            {step === 0 && (
              <>
                <h2 className="text-xl font-bold">{operator ? 'Who needs help? (the person, not the caller)' : t('whoQuestion')}</h2>
                {!operator && <div className="grid gap-3 sm:grid-cols-2">
                  <ToggleCard selected={forSelf === true} onClick={() => setForSelf(true)} icon={<User className="h-6 w-6" />} title={t('myself')} hint={t('myselfHint')} />
                  <ToggleCard selected={forSelf === false} onClick={() => setForSelf(false)} icon={<Users className="h-6 w-6" />} title={t('familyMember')} hint={t('familyHint')} />
                </div>}
                <Input label={t('fullName')} error={e.fullName?.message} valid={v.fullName.length > 1} {...register('fullName')} />
                <div className="grid grid-cols-2 gap-3">
                  <Input label={t('age')} type="number" inputMode="numeric" min={0} max={120} error={e.age?.message} {...register('age')} />
                  <Select label={t('preferredLanguage')} {...register('primaryLanguage')}>
                    {(Object.keys(LANGUAGE_NAMES) as Language[]).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l]}</option>)}
                  </Select>
                </div>
                <Input label={operator ? 'Callback number (optional)' : t('phoneOptional')} inputMode="numeric" maxLength={10} error={e.phone?.message} {...register('phone')} />
              </>
            )}

            {step === 1 && (
              <>
                <h2 className="text-xl font-bold">{t('whereQuestion')}</h2>
                <Button variant="secondary" size="lg" className="w-full" icon={<Crosshair className="h-5 w-5" />} loading={geo.state === 'locating'} onClick={useGps}>
                  {geo.state === 'locating' ? t('locating') : t('useGps')}
                </Button>
                <p className="text-center text-sm text-muted">{t('tapMap')}</p>
                <div className="h-64 overflow-hidden rounded-2xl border border-line sm:h-80">
                  <BaseMap center={[v.lat, v.lng]} zoom={14} onClick={(lat, lng) => { setValue('lat', lat); setValue('lng', lng); }}>
                    <Marker position={[v.lat, v.lng]} icon={homeIcon()} />
                    <Recenter to={[v.lat, v.lng]} />
                  </BaseMap>
                </div>
                <p className="text-xs text-muted">{v.lat.toFixed(5)}, {v.lng.toFixed(5)}</p>
                <Textarea label={t('address')} error={e.address?.message} {...register('address')} />
                <Input label={t('locality')} {...register('locality')} />
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="text-xl font-bold">{t('healthQuestion')}</h2>
                <div className="card space-y-3 border-primary/30 bg-primary/5 p-4">
                  <h3 className="flex items-center gap-2 font-bold"><Sparkles className="h-5 w-5 text-primary" /> {t('describeTitle')}</h3>
                  <p className="text-sm text-muted">{t('describeHint')}</p>
                  <Textarea label={t('describeTitle')} placeholder={t('describePlaceholder')} rows={3} maxLength={1000} value={story} onChange={(ev) => setStory(ev.target.value)} />
                  <Button variant="secondary" className="w-full" icon={<Sparkles className="h-4 w-4" />} loading={reading} disabled={story.trim().length < 3} onClick={understand}>{t('describeButton')}</Button>
                  {understood && (
                    <div className="space-y-2 rounded-xl bg-surface p-3 text-sm" role="status">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold">{t('describeApplied')}</span>
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-bold text-primary">{understood.source === 'ai' ? t('describeAi') : t('describeKeywords')}</span>
                      </div>
                      <p>{understood.summary}</p>
                      {understood.findings.length > 0 && <ul className="list-disc space-y-0.5 pl-5 text-muted">{understood.findings.map((f) => <li key={f}>{f}</li>)}</ul>}
                    </div>
                  )}
                </div>
                <p className="text-sm text-muted">{t('healthHint')}</p>
                <h3 className="label pt-2">{t('mobility')}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(MOBILITY_LABEL) as Mobility[]).map((m) => {
                    const Icon = MOBILITY_ICON[m];
                    return <ToggleCard key={m} selected={v.mobility === m} onClick={() => setValue('mobility', m)} icon={<Icon className="h-6 w-6" />} title={t(`mobility${m}` as const)} color={m === 'INDEPENDENT' ? '#16A34A' : '#EA580C'} />;
                  })}
                </div>
                <h3 className="label pt-2">{t('medical')}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {(Object.keys(MEDICAL_LABEL) as MedicalDependency[]).map((m) => {
                    const Icon = MED_ICON[m];
                    return <ToggleCard key={m} selected={v.medicalDependencies.includes(m)} onClick={() => toggleMed(m)} icon={<Icon className="h-6 w-6" />} title={t(`med${m}` as const)} color="#DC2626" />;
                  })}
                </div>
                <h3 className="label pt-2">{t('impairments')}</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  <ToggleCard selected={v.visualImpairment} onClick={() => setValue('visualImpairment', !v.visualImpairment)} icon={<Eye className="h-6 w-6" />} title={t('visual')} color="#7C3AED" />
                  <ToggleCard selected={v.hearingImpairment} onClick={() => setValue('hearingImpairment', !v.hearingImpairment)} icon={<Ear className="h-6 w-6" />} title={t('hearing')} color="#7C3AED" />
                  <ToggleCard selected={v.cognitiveImpairment} onClick={() => setValue('cognitiveImpairment', !v.cognitiveImpairment)} icon={<Brain className="h-6 w-6" />} title={t('cognitive')} color="#7C3AED" />
                  <ToggleCard selected={v.pregnant} onClick={() => { setValue('pregnant', !v.pregnant); if (v.pregnant) setValue('pregnancyTrimester', null); }} icon={<HeartPulse className="h-6 w-6" />} title={t('pregnant')} color="#DB2777" />
                </div>
                {v.pregnant && (
                  <div>
                    <span className="label">{t('trimester')}</span>
                    <div className="mt-2 flex gap-2">
                      {[1, 2, 3].map((n) => <Chip key={n} selected={v.pregnancyTrimester === n} onClick={() => setValue('pregnancyTrimester', n)}>{n}</Chip>)}
                    </div>
                  </div>
                )}
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="text-xl font-bold">{t('householdQuestion')}</h2>
                <ToggleCard selected={v.livesAlone} onClick={() => setValue('livesAlone', !v.livesAlone)} icon={<Home className="h-6 w-6" />} title={t('livesAlone')} hint={t('livesAloneHint')} color="#EA580C" />
                <ToggleCard selected={v.hasVehicle} onClick={() => setValue('hasVehicle', !v.hasVehicle)} icon={<Car className="h-6 w-6" />} title={t('hasVehicle')} hint={t('hasVehicleHint')} color="#16A34A" />
                <div className="card flex items-center gap-3 p-4">
                  <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent/10 text-accent"><Baby className="h-6 w-6" /></span>
                  <span className="flex-1 font-semibold">{t('childrenUnder5')}</span>
                  <button type="button" aria-label="Fewer" onClick={() => setValue('childrenUnder5Count', Math.max(0, Number(v.childrenUnder5Count) - 1))} className="grid h-12 w-12 place-items-center rounded-xl border border-line text-xl font-bold">−</button>
                  <motion.span key={v.childrenUnder5Count} initial={{ scale: 1.4 }} animate={{ scale: 1 }} className="w-8 text-center font-display text-2xl font-bold" aria-live="polite">{v.childrenUnder5Count}</motion.span>
                  <button type="button" aria-label="More" onClick={() => setValue('childrenUnder5Count', Math.min(10, Number(v.childrenUnder5Count) + 1))} className="grid h-12 w-12 place-items-center rounded-xl border border-line text-xl font-bold">+</button>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="text-xl font-bold">{t('contactQuestion')}</h2>
                <p className="text-sm text-muted">{t('contactHint')}</p>
                <Input label={t('contactName')} {...register('emergencyContactName')} />
                <Input label={t('contactPhone')} inputMode="numeric" maxLength={10} error={e.emergencyContactPhone?.message} {...register('emergencyContactPhone')} />
                <Textarea label={t('notes')} placeholder={t('notesPlaceholder')} {...register('notes')} />
              </>
            )}

            {step === 5 && (
              <>
                <h2 className="text-xl font-bold">{t('reviewQuestion')}</h2>
                <dl className="card divide-y divide-line text-sm">
                  {[
                    [t('fullName'), `${v.fullName}, ${v.age}`],
                    [t('address'), `${v.address}${v.locality ? `, ${v.locality}` : ''}`],
                    [t('mobility'), t(`mobility${v.mobility}` as const)],
                    [t('medical'), v.medicalDependencies.map((m) => t(`med${m}` as const)).join(', ') || '—'],
                    [t('householdQuestion'), [v.livesAlone && t('livesAlone'), v.hasVehicle && t('hasVehicle'), Number(v.childrenUnder5Count) > 0 && `${v.childrenUnder5Count} × ${t('childrenUnder5')}`].filter(Boolean).join(' · ') || '—'],
                    [t('contactQuestion'), v.emergencyContactName ? `${v.emergencyContactName} ${v.emergencyContactPhone}` : '—'],
                  ].map(([k, val]) => (
                    <div key={k} className="flex gap-3 p-3"><dt className="w-28 shrink-0 text-muted">{k}</dt><dd className="font-medium">{val}</dd></div>
                  ))}
                </dl>
                {preview && (
                  <div className="card p-4">
                    <div className="flex items-center justify-between"><span className="label">{t('priorityScore')}</span><PriorityBadge level={preview.level} score={preview.score} /></div>
                    {preview.breakdown.length > 0 && <div className="mt-3"><ScoreBars items={preview.breakdown} /></div>}
                  </div>
                )}
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      <div className="sticky bottom-20 mt-6 flex gap-3 rounded-2xl bg-bg/80 py-2 backdrop-blur">
        {step > 0 && <Button variant="outline" size="lg" onClick={() => go(step - 1)}>{t('back')}</Button>}
        <Button type="submit" size="lg" className="flex-1" loading={formState.isSubmitting}>{step === 5 ? (submitLabel ?? t('submit')) : t('next')}</Button>
      </div>
    </form>
  );
}

/** Convert form values into the API's profile shape. */
export function toPayload(v: ProfileValues) {
  return {
    ...v,
    age: Number(v.age),
    childrenUnder5Count: Number(v.childrenUnder5Count),
    phone: v.phone || null,
    emergencyContactPhone: v.emergencyContactPhone || null,
    emergencyContactName: v.emergencyContactName || null,
    locality: v.locality || null,
    notes: v.notes || null,
    pregnancyTrimester: v.pregnant ? v.pregnancyTrimester : null,
  };
}
