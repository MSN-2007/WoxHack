import { Suspense, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  BarChart3,
  Bell,
  HandHeart,
  House,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Map as MapIcon,
  Menu,
  Users,
} from 'lucide-react';
import { useAdmin, upsert } from '@/store/admin';
import { useAuth } from '@/store/auth';
import { useSocketEvent, useSocketStatus } from '@/hooks/useSocket';
import { notify } from '@/lib/toast';
import { cn } from '@/lib/cn';
import { ErrorState, SkeletonList } from '@/components/ui';
import { Logo } from './Logo';
import { RequestDrawer } from '@/features/admin/RequestDrawer';

const NAV = [
  { to: '/admin', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/admin/map', label: 'Live Map', icon: MapIcon },
  { to: '/admin/requests', label: 'Requests', icon: ListChecks },
  { to: '/admin/people', label: 'People', icon: Users },
  { to: '/admin/volunteers', label: 'Volunteers', icon: HandHeart },
  { to: '/admin/shelters', label: 'Shelters', icon: House },
  { to: '/admin/alerts', label: 'Alerts & Zones', icon: Bell },
  { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
  { to: '/admin/activity', label: 'Activity Log', icon: Activity },
];

export default function AdminLayout() {
  const navigate = useNavigate();
  const location = useLocation();
  const logout = useAuth((s) => s.logout);
  const { loaded, load, upsertRequest, patch, openRequest } = useAdmin();
  const [error, setError] = useState<unknown>(null);
  const [menu, setMenu] = useState(false);
  const live = useSocketStatus();

  const reload = () => load().then(() => setError(null), setError);
  useEffect(() => {
    void reload();
    // Portaled drawers/modals live on <body>, so the dark theme goes there too.
    document.body.classList.add('theme-dark');
    return () => document.body.classList.remove('theme-dark');
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useSocketEvent('request:created', (r) => {
    upsertRequest(r);
    if (r.priorityLevel === 'CRITICAL')
      notify.critical(
        `New CRITICAL request in ${r.profile.locality ?? 'the zone'}`,
        `${r.profile.fullName} · ${r.source.replace('_', ' ')} · score ${r.priorityScore}`,
        () => openRequest(r.id),
      );
    else
      notify.info(
        `New ${r.priorityLevel.toLowerCase()} request`,
        `${r.profile.fullName} · ${r.profile.locality ?? ''}`,
      );
  });
  useSocketEvent('request:updated', upsertRequest);
  useSocketEvent('request:assigned', upsertRequest);
  useSocketEvent('requests:rescored', (list) => {
    const m = new Map(list.map((x) => [x.id, x]));
    patch({
      requests: useAdmin
        .getState()
        .requests.map((r) => (m.has(r.id) ? { ...r, ...m.get(r.id) } : r)),
    });
  });
  useSocketEvent('stats:updated', (stats) => patch({ stats }));
  useSocketEvent('volunteer:updated', (v) =>
    patch({ volunteers: upsert(useAdmin.getState().volunteers, v) }),
  );
  useSocketEvent('volunteer:availability', ({ volunteerId, available }) =>
    patch({
      volunteers: useAdmin
        .getState()
        .volunteers.map((v) => (v.id === volunteerId ? { ...v, available } : v)),
    }),
  );
  useSocketEvent('volunteer:location', ({ volunteerId, lat, lng, at }) =>
    patch({
      volunteers: useAdmin
        .getState()
        .volunteers.map((v) =>
          v.id === volunteerId ? { ...v, lat, lng, locationUpdatedAt: at } : v,
        ),
    }),
  );
  useSocketEvent('shelter:updated', (s) =>
    patch({ shelters: upsert(useAdmin.getState().shelters, s) }),
  );
  useSocketEvent('shelter:deleted', ({ id }) =>
    patch({ shelters: useAdmin.getState().shelters.filter((s) => s.id !== id) }),
  );
  useSocketEvent('zone:updated', (z) => patch({ zones: upsert(useAdmin.getState().zones, z) }));
  useSocketEvent('zone:deleted', ({ id }) =>
    patch({ zones: useAdmin.getState().zones.filter((z) => z.id !== id) }),
  );
  useSocketEvent('activity:new', (a) =>
    patch({ activity: [a, ...useAdmin.getState().activity].slice(0, 60) }),
  );
  useSocketEvent(
    'alert:broadcast',
    (a) => 'counts' in a && patch({ alerts: upsert(useAdmin.getState().alerts, a) }),
  );
  useSocketEvent('alert:escalated', (a) => {
    patch({ alerts: upsert(useAdmin.getState().alerts, a) });
    if (a.counts.unresponsive)
      notify.critical(
        `${a.counts.unresponsive} people did not respond`,
        `Auto-flagged from “${a.title}”`,
      );
  });
  useSocketEvent('checkin:updated', ({ alertId, counts }) =>
    patch({
      alerts: useAdmin.getState().alerts.map((a) => (a.id === alertId ? { ...a, counts } : a)),
    }),
  );

  const sidebar = (
    <nav className="flex flex-col gap-1 p-3" aria-label="Control room">
      {NAV.map((n) => (
        <NavLink
          key={n.to}
          to={n.to}
          end={n.end}
          onClick={() => setMenu(false)}
          className="relative flex min-h-[44px] items-center gap-3 rounded-xl px-3 text-sm font-semibold"
        >
          {({ isActive }) => (
            <>
              {isActive && (
                <motion.span
                  layoutId="admin-nav"
                  className="absolute inset-0 rounded-xl bg-primary/20 ring-1 ring-primary/40"
                />
              )}
              <n.icon
                className={cn('relative h-5 w-5', isActive ? 'text-teal-300' : 'text-muted')}
                aria-hidden
              />
              <span className={cn('relative', isActive ? 'text-ink' : 'text-muted')}>
                {n.label}
              </span>
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );

  return (
    <div className="theme-dark min-h-screen bg-bg text-ink">
      <aside className="fixed inset-y-0 left-0 z-[600] hidden w-60 flex-col border-r border-line bg-surface lg:flex">
        <div className="px-4 py-4">
          <Logo light to="/admin" />
        </div>
        {sidebar}
        <div className="mt-auto p-3">
          <button
            onClick={() => {
              logout();
              navigate('/');
            }}
            className="flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-white/5"
          >
            <LogOut className="h-5 w-5" /> Sign out
          </button>
        </div>
      </aside>
      <AnimatePresence>
        {menu && (
          <motion.aside
            initial={{ x: -260 }}
            animate={{ x: 0 }}
            exit={{ x: -260 }}
            className="fixed inset-y-0 left-0 z-[700] w-60 border-r border-line bg-surface lg:hidden"
          >
            <div className="px-4 py-4">
              <Logo light to="/admin" />
            </div>
            {sidebar}
          </motion.aside>
        )}
      </AnimatePresence>
      <div className="lg:pl-60">
        <header className="sticky top-0 z-[500] flex items-center gap-3 border-b border-line bg-bg/85 px-4 py-3 backdrop-blur">
          <button
            className="grid h-10 w-10 place-items-center rounded-xl hover:bg-white/5 lg:hidden"
            aria-label="Menu"
            onClick={() => setMenu(!menu)}
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-muted">
              GHMC Control Room
            </p>
            <h1 className="font-display text-lg font-bold">Musi River Flood Response</h1>
          </div>
          <span
            className={cn(
              'ml-auto flex items-center gap-2 rounded-full px-3 py-1 text-xs font-bold',
              live ? 'bg-low/15 text-green-400' : 'bg-critical/15 text-red-400',
            )}
            aria-live="polite"
          >
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                live ? 'animate-pulse bg-green-400' : 'bg-red-400',
              )}
            />{' '}
            {live ? 'LIVE' : 'Reconnecting…'}
          </span>
        </header>
        <main className="p-4 lg:p-6">
          {error && !loaded ? (
            <ErrorState onRetry={reload} />
          ) : !loaded ? (
            <SkeletonList rows={6} />
          ) : (
            <motion.div
              key={location.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Suspense fallback={<SkeletonList rows={4} />}><Outlet /></Suspense>
            </motion.div>
          )}
        </main>
      </div>
      <RequestDrawer />
    </div>
  );
}
