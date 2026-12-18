import { SkeletonList } from '@/components/ui';
import { Suspense, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Home, LogOut, Navigation, Type } from 'lucide-react';
import type { CitizenOverviewDTO, Language } from '@shared/types';
import { STATUS_LABEL } from '@shared/labels';
import { api } from '@/lib/api';
import { notify } from '@/lib/toast';
import { useApi } from '@/hooks/useApi';
import { useSocket, useSocketEvent } from '@/hooks/useSocket';
import { useAuth } from '@/store/auth';
import { usePrefs } from '@/store/prefs';
import { LANGUAGE_NAMES, useT } from '@/i18n';
import { cn } from '@/lib/cn';
import { Logo } from './Logo';
import { AlertModal } from '@/features/alerts/AlertModal';
import { playSiren } from '@/lib/siren';

export interface CitizenCtx {
  overview: CitizenOverviewDTO | null;
  loading: boolean;
  error: unknown;
  reload: () => Promise<void>;
}
export const useCitizen = () => useOutletContext<CitizenCtx>();

export function LanguageSwitcher({ dark }: { dark?: boolean }) {
  const { lang, setLang } = usePrefs();
  const setUser = useAuth((s) => s.setUser);
  const user = useAuth((s) => s.user);
  const choose = (l: Language) => {
    setLang(l);
    if (user)
      api
        .patch<typeof user>('/auth/me', { preferredLanguage: l })
        .then(setUser)
        .catch(() => undefined);
  };
  return (
    <div
      role="group"
      aria-label="Language"
      className={cn('flex rounded-xl p-1', dark ? 'bg-white/10' : 'bg-ink/5')}
    >
      {(Object.keys(LANGUAGE_NAMES) as Language[]).map((l) => (
        <button
          key={l}
          onClick={() => choose(l)}
          aria-pressed={lang === l}
          className="relative min-h-[40px] min-w-[44px] rounded-lg px-2 text-sm font-semibold"
        >
          {lang === l && (
            <motion.span
              layoutId="lang-pill"
              className="absolute inset-0 rounded-lg bg-surface shadow-soft"
            />
          )}
          <span
            className={cn(
              'relative',
              lang === l ? 'text-primary' : dark ? 'text-white/80' : 'text-muted',
            )}
          >
            {LANGUAGE_NAMES[l]}
          </span>
        </button>
      ))}
    </div>
  );
}

export default function CitizenLayout() {
  const t = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useAuth((s) => s.logout);
  const { largeText, toggleLargeText } = usePrefs();
  const socket = useSocket();
  const { data, loading, error, reload } = useApi(() =>
    api.get<CitizenOverviewDTO>('/citizen/overview'),
  );

  // Hear events for people registered after the socket connected.
  useEffect(() => {
    socket.emit('rooms:refresh');
  }, [socket, data?.profiles.length]);

  useSocketEvent('alert:broadcast', (a) => {
    void reload();
    playSiren(5);
    navigator.vibrate?.([600, 200, 600, 200, 600, 200, 600]); // Android only; iPhone Safari has no vibration API
    if ('alert' in a && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(`⚠ ${a.alert.title}`, { body: a.alert.messageEn, tag: a.alert.id });
    }
  });
  useSocketEvent('checkin:updated', () => void reload());
  useSocketEvent('profile:updated', () => void reload());
  useSocketEvent('shelter:updated', () => void reload());
  useSocketEvent('request:updated', (r) => {
    if (!data?.profiles.some((p) => p.id === r.citizenProfileId)) return;
    notify.info(
      `${r.profile.fullName.split(' ')[0]}: ${STATUS_LABEL[r.status]}`,
      r.volunteer
        ? `${r.volunteer.name}${r.etaMinutes ? ` · ~${r.etaMinutes} min` : ''}`
        : undefined,
    );
    void reload();
  });
  useSocketEvent('request:assigned', () => void reload());

  const nav = [
    { to: '/citizen', label: t('home'), icon: Home, end: true },
    { to: '/citizen/track', label: t('track'), icon: Navigation, end: false },
  ];

  return (
    <div className="min-h-screen pb-24">
      <header className="sticky top-0 z-[500] border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
          <Logo to="/citizen" compact />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitcher />
            <button
              onClick={toggleLargeText}
              aria-pressed={largeText}
              aria-label={t('largeText')}
              title={t('largeText')}
              className={cn(
                'grid h-11 w-11 place-items-center rounded-xl',
                largeText ? 'bg-primary text-white' : 'text-muted hover:bg-ink/5',
              )}
            >
              <Type className="h-5 w-5" />
            </button>
            <button
              onClick={() => {
                logout();
                navigate('/');
              }}
              aria-label={t('signOut')}
              title={t('signOut')}
              className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-ink/5"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-4">
        {/* enter-only: an exit animation around <Outlet> can stall when the page swaps mid-exit */}
        <motion.div
          key={location.pathname}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22 }}
        >
          <Suspense fallback={<SkeletonList rows={4} />}><Outlet context={{ overview: data, loading, error, reload } satisfies CitizenCtx} /></Suspense>
        </motion.div>
      </main>

      <nav
        className="fixed inset-x-0 bottom-0 z-[500] border-t border-line bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
        aria-label="Main"
      >
        <div className="mx-auto flex max-w-3xl">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.end}
              className="relative flex min-h-[60px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-semibold"
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <motion.span
                      layoutId="citizen-nav"
                      className="absolute inset-x-6 top-0 h-1 rounded-b-full bg-primary"
                    />
                  )}
                  <n.icon
                    className={cn('h-6 w-6', isActive ? 'text-primary' : 'text-muted')}
                    aria-hidden
                  />
                  <span className={isActive ? 'text-primary' : 'text-muted'}>{n.label}</span>
                </>
              )}
            </NavLink>
          ))}
        </div>
      </nav>

      {data && <AlertModal alerts={data.alerts} onAnswered={reload} />}
    </div>
  );
}
