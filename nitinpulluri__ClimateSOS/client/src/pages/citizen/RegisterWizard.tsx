import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Heart, ShieldCheck } from 'lucide-react';
import type { CitizenProfileDTO } from '@shared/types';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { useT } from '@/i18n';
import { usePrefs } from '@/store/prefs';
import { useCitizen } from '@/components/layout/CitizenLayout';
import { Button, Card, ScoreBars, SkeletonList } from '@/components/ui';
import { PRIORITY_COLOR } from '@/lib/theme';
import { ProfileWizard, emptyProfile, profileToValues, toPayload } from '@/features/citizen/ProfileWizard';

export default function RegisterWizard() {
  const t = useT();
  const navigate = useNavigate();
  const { id } = useParams();
  const lang = usePrefs((s) => s.lang);
  const { overview, reload } = useCitizen();
  const [saved, setSaved] = useState<CitizenProfileDTO | null>(null);
  const editing = id ? overview?.profiles.find((p) => p.id === id) : undefined;

  if (id && !overview) return <SkeletonList />;

  if (saved) {
    const high = saved.vulnerabilityScore >= 30;
    return (
      <Card className="p-6 text-center">
        <motion.div initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring' }} className="mx-auto grid h-28 w-28 place-items-center rounded-full font-display text-4xl font-extrabold text-white shadow-lift" style={{ background: PRIORITY_COLOR[saved.vulnerabilityLevel] }}>
          {saved.vulnerabilityScore}
        </motion.div>
        <h1 className="mt-4 flex items-center justify-center gap-2 text-2xl font-extrabold"><ShieldCheck className="h-6 w-6 text-low" /> {t('scoreTitle')}</h1>
        <p className="mt-1 text-muted">{saved.fullName}</p>
        <div className="mt-6 text-left">
          {high ? (
            <>
              <p className="mb-3 flex items-center gap-2 font-semibold"><Heart className="h-5 w-5 text-critical" /> {t('prioritisedBecause')}</p>
              <ScoreBars items={saved.vulnerabilityBreakdown} />
            </>
          ) : (
            <p className="rounded-xl bg-primary-light/50 p-4 text-sm">{t('lowPriorityNote')}</p>
          )}
          <p className="mt-4 text-xs text-muted">{t('scoreExplain')}</p>
        </div>
        <Button size="lg" className="mt-6 w-full" onClick={() => navigate('/citizen')}>{t('goHome')}</Button>
      </Card>
    );
  }

  return (
    <div>
      <h1 className="mb-4 text-2xl font-extrabold">{editing ? t('wizardEditTitle') : t('wizardTitle')}</h1>
      <ProfileWizard
        initial={editing ? profileToValues(editing) : emptyProfile(lang)}
        startAt={editing ? 0 : 0}
        onSubmit={async (v) => {
          const p = editing ? await api.put<CitizenProfileDTO>(`/profiles/${editing.id}`, toPayload(v)) : await api.post<CitizenProfileDTO>('/profiles', toPayload(v));
          notify.success(t('scoreTitle'));
          await reload();
          setSaved(p);
        }}
      />
    </div>
  );
}
