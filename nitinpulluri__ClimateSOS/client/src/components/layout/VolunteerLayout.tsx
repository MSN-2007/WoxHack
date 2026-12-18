import { Suspense, useEffect } from 'react';
import { Navigate, Outlet, useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LogOut, Type } from 'lucide-react';
import { usePrefs } from '@/store/prefs';
import type { VolunteerOverviewDTO } from '@shared/types';
import { api, ApiError } from '@/lib/api';
import { notify } from '@/lib/toast';
import { useApi } from '@/hooks/useApi';
import { useSocket, useSocketEvent } from '@/hooks/useSocket';
import { useAuth } from '@/store/auth';
import { SkeletonList, ErrorState } from '@/components/ui';
import { Logo } from './Logo';
import { LanguageSwitcher } from './CitizenLayout';
import { useVT } from '@/i18n/volunteer';

export interface VolunteerCtx {
  overview: VolunteerOverviewDTO;
  reload: () => Promise<void>;
}
/**
 * Returns null for a moment while the setup screen animates out (it still holds
 * the old, empty context), so pages must render a skeleton when it is null.
 */
export const useVolunteer = () => {
  const ctx = useOutletContext<Partial<VolunteerCtx> | undefined>();
  return ctx?.overview ? (ctx as VolunteerCtx) : null;
};

export default function VolunteerLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout, setUser } = useAuth();
  const socket = useSocket();
  const { largeText, toggleLargeText } = usePrefs();
  const t = useVT();
  const onSetup = location.pathname.endsWith('/setup');
  const { data, error, loading, reload } = useApi(
    () => api.get<VolunteerOverviewDTO>('/volunteer/overview'),
    [user?.volunteerProfileId],
  );

  useEffect(() => {
    if (data && user && !user.volunteerProfileId)
      setUser({ ...user, volunteerProfileId: data.profile.id });
    socket.emit('rooms:refresh');
  }, [data?.profile.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useSocketEvent('request:assigned', (r) => {
    if (r.assignedVolunteerId === data?.profile.id)
      notify.critical(
        `New assignment: ${r.profile.fullName}`,
        `${r.priorityLevel} · ${r.profile.locality ?? ''}`,
      );
    void reload();
  });
  useSocketEvent('request:created', () => void reload());
  useSocketEvent('request:updated', () => void reload());
  useSocketEvent('requests:rescored', () => void reload());
  useSocketEvent('shelter:updated', () => void reload());

  const noProfile = error instanceof ApiError && error.code === 'NO_VOLUNTEER_PROFILE';
  if (noProfile && !onSetup) return <Navigate to="/volunteer/setup" replace />;

  return (
    <div className="min-h-screen pb-10">
      <header className="sticky top-0 z-[500] bg-hero text-white shadow-lift">
        <div className="mx-auto flex max-w-3xl items-center gap-2 px-3 py-2">
          <Logo light compact to="/volunteer" />
          <span className="ml-1 rounded-full bg-volunteer px-2 py-0.5 text-xs font-bold">
            {t('volunteer')}
          </span>
          <div className="ml-auto">
            <LanguageSwitcher dark />
          </div>
          <button
            onClick={toggleLargeText}
            aria-pressed={largeText}
            aria-label={t('largeText')}
            title={t('largeText')}
            className={`grid h-11 w-11 place-items-center rounded-xl ${largeText ? 'bg-white text-primary' : 'hover:bg-white/10'}`}
          >
            <Type className="h-5 w-5" />
          </button>
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            aria-label={t('signOut')}
            className="flex min-h-[44px] items-center gap-2 rounded-xl px-3 text-sm font-semibold hover:bg-white/10"
          >
            <LogOut className="h-4 w-4" /> <span className="hidden sm:inline">{t('signOut')}</span>
          </button>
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
          {onSetup ? (
            <Suspense fallback={<SkeletonList rows={4} />}><Outlet context={{ overview: data, reload }} /></Suspense>
          ) : loading && !data ? (
            <SkeletonList />
          ) : !data ? (
            <ErrorState onRetry={reload} />
          ) : (
            <Suspense fallback={<SkeletonList rows={4} />}><Outlet context={{ overview: data, reload } satisfies VolunteerCtx} /></Suspense>
          )}
        </motion.div>
      </main>
    </div>
  );
}
