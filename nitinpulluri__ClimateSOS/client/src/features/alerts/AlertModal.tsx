import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, LifeBuoy, Volume2, VolumeX, TriangleAlert } from 'lucide-react';
import type { CitizenAlertDTO } from '@shared/types';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { speak, speechSupported, stopSpeaking } from '@/lib/speech';
import { usePrefs } from '@/store/prefs';
import { useT } from '@/i18n';
import { useNow } from '@/hooks/useNow';
import { Button } from '@/components/ui';

/**
 * Full-screen alert: shown whenever a person this citizen looks after has an
 * unanswered check-in on a live (not yet escalated) alert.
 */
export function AlertModal({ alerts, onAnswered }: { alerts: CitizenAlertDTO[]; onAnswered: () => void }) {
  const t = useT();
  const lang = usePrefs((s) => s.lang);
  const now = useNow(1000);
  const [busy, setBusy] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);

  const pending = useMemo(() => {
    for (const a of alerts) {
      const open = a.receipts.filter((r) => r.response === 'NONE');
      if (open.length && !a.alert.escalatedAt) return { a, open };
    }
    return null;
  }, [alerts]);

  if (!pending) return null;
  const { a, open } = pending;
  const msg = { en: a.alert.messageEn, te: a.alert.messageTe, hi: a.alert.messageHi };
  const secondsLeft = Math.max(0, Math.round((new Date(a.alert.deadlineAt).getTime() - now) / 1000));

  const respond = async (citizenProfileId: string, response: 'SAFE' | 'NEED_HELP') => {
    setBusy(citizenProfileId + response);
    try {
      await api.post(`/alerts/${a.alert.id}/respond`, { citizenProfileId, response });
      notify.success(response === 'SAFE' ? t('thanksSafe') : t('helpComing'));
      stopSpeaking();
      setSpeaking(false);
      onAnswered();
    } catch (err) {
      notify.error(err, () => respond(citizenProfileId, response));
    } finally {
      setBusy(null);
    }
  };

  const read = async () => {
    if (speaking) {
      stopSpeaking();
      return setSpeaking(false);
    }
    setSpeaking(true);
    const used = await speak({ en: `${a.alert.title}. ${msg.en}`, te: msg.te, hi: msg.hi }, lang, () => setSpeaking(false));
    if (!used) setSpeaking(false);
    else if (used !== lang) notify.info(t('voiceFallback'));
  };

  return createPortal(
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-[2000] flex flex-col overflow-y-auto bg-critical text-white" role="alertdialog" aria-modal="true" aria-labelledby="alert-title" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <motion.div className="mx-auto flex w-full max-w-lg flex-1 flex-col px-5 pb-8 pt-8" initial={{ y: 40 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
          <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-wider text-red-100">
            <TriangleAlert className="h-5 w-5 animate-pulse" /> {t('alertTitle')} · {a.alert.hazardZoneName}
          </div>
          <h1 id="alert-title" className="mt-3 text-3xl font-extrabold leading-tight">{a.alert.title}</h1>
          <p className="mt-3 text-lg leading-relaxed text-red-50">{msg[lang]}</p>
          {speechSupported() && (
            <button onClick={read} className="mt-4 inline-flex min-h-[48px] w-fit items-center gap-2 rounded-xl bg-white/15 px-4 font-semibold hover:bg-white/25">
              {speaking ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />} {speaking ? t('stopReading') : t('readAloud')}
            </button>
          )}
          <p className="mt-4 text-sm text-red-100">
            {t('answerBy', { min: Math.ceil(secondsLeft / 60) })} · {Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, '0')}
          </p>

          <div className="mt-6 space-y-6">
            {open.map((r) => (
              <section key={r.citizenProfileId} className="rounded-3xl bg-white p-4 text-ink shadow-2xl">
                <h2 className="text-lg font-bold">{t('areYouSafe')} <span className="text-muted">— {r.fullName}</span></h2>
                <div className="mt-4 grid gap-3">
                  <Button size="xl" variant="success" className="w-full" icon={<CheckCircle2 className="h-7 w-7" />} loading={busy === r.citizenProfileId + 'SAFE'} disabled={!!busy} onClick={() => respond(r.citizenProfileId, 'SAFE')}>
                    {t('imSafe')}
                  </Button>
                  <Button size="xl" variant="danger" className="w-full" icon={<LifeBuoy className="h-7 w-7" />} loading={busy === r.citizenProfileId + 'NEED_HELP'} disabled={!!busy} onClick={() => respond(r.citizenProfileId, 'NEED_HELP')}>
                    {t('iNeedHelp')}
                  </Button>
                </div>
              </section>
            ))}
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>,
    document.body,
  );
}
