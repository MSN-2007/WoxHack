import { Component, lazy, Suspense, useEffect, type ComponentType, type ReactNode } from 'react';
import { AnimatePresence } from 'framer-motion';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import type { Role } from '@shared/types';
import { homeFor, useAuth } from '@/store/auth';
import { usePrefs } from '@/store/prefs';
import { SkeletonList } from '@/components/ui';
import Landing from '@/pages/public/Landing';
import AuthPage from '@/pages/public/AuthPage';
import LivePage from '@/pages/public/LivePage';

// Every screen loads on demand; we also fetch them all in the background right after
// start-up, so tapping around never waits on (or fails at) a download mid-demo.
const loaders: (() => Promise<unknown>)[] = [];
function lazyPage<T extends ComponentType<any>>(load: () => Promise<{ default: T }>) { // eslint-disable-line @typescript-eslint/no-explicit-any
  loaders.push(load);
  return lazy(load);
}

/** If a screen fails to load (e.g. the app was updated while the page was open), reload once instead of going blank. */
class ScreenErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err: unknown) {
    const msg = String((err as Error)?.message ?? err);
    if (/dynamically imported module|Importing a module script failed|Loading chunk|MIME type/i.test(msg) && !sessionStorage.getItem('reloadedForUpdate')) {
      sessionStorage.setItem('reloadedForUpdate', '1');
      window.location.reload();
    }
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="text-lg font-bold">Something went wrong loading this screen.</p>
          <button type="button" className="btn-primary mt-4 rounded-xl bg-primary px-6 py-3 font-semibold text-white" onClick={() => window.location.reload()}>Reload</button>
        </div>
      </div>
    );
  }
}

const CitizenLayout = lazyPage(() => import('@/components/layout/CitizenLayout'));
const CitizenHome = lazyPage(() => import('@/pages/citizen/CitizenHome'));
const RegisterWizard = lazyPage(() => import('@/pages/citizen/RegisterWizard'));
const Tracker = lazyPage(() => import('@/pages/citizen/Tracker'));
const VolunteerLayout = lazyPage(() => import('@/components/layout/VolunteerLayout'));
const VolunteerSetup = lazyPage(() => import('@/pages/volunteer/VolunteerSetup'));
const VolunteerHome = lazyPage(() => import('@/pages/volunteer/VolunteerHome'));
const Mission = lazyPage(() => import('@/pages/volunteer/Mission'));
const AdminLayout = lazyPage(() => import('@/components/layout/AdminLayout'));
const Dashboard = lazyPage(() => import('@/pages/admin/Dashboard'));
const LiveMapPage = lazyPage(() => import('@/pages/admin/LiveMapPage'));
const RequestsPage = lazyPage(() => import('@/pages/admin/RequestsPage'));
const PeoplePage = lazyPage(() => import('@/pages/admin/PeoplePage'));
const VolunteersPage = lazyPage(() => import('@/pages/admin/VolunteersPage'));
const SheltersPage = lazyPage(() => import('@/pages/admin/SheltersPage'));
const AlertsPage = lazyPage(() => import('@/pages/admin/AlertsPage'));
const AnalyticsPage = lazyPage(() => import('@/pages/admin/AnalyticsPage'));
const ActivityPage = lazyPage(() => import('@/pages/admin/ActivityPage'));

/** Client-side role guard (the server enforces the same rules). */
function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const user = useAuth((s) => s.user);
  const loc = useLocation();
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />;
  if (user.role !== role) return <Navigate to={homeFor(user)} replace />;
  return <>{children}</>;
}

export default function App() {
  const location = useLocation();
  const largeText = usePrefs((s) => s.largeText);
  useEffect(() => {
    document.documentElement.classList.toggle('large-text', largeText);
  }, [largeText]);
  useEffect(() => {
    sessionStorage.removeItem('reloadedForUpdate');
    const id = window.setTimeout(() => loaders.forEach((load) => void load().catch(() => undefined)), 800);
    return () => window.clearTimeout(id);
  }, []);
  // Animate between top-level sections; nested layouts animate their own outlets.
  const section = location.pathname.split('/')[1] || 'home';

  return (
    <ScreenErrorBoundary>
    <Suspense fallback={<SkeletonList className="mx-auto max-w-3xl p-6" />}>
      <AnimatePresence mode="wait">
        <Routes location={location} key={section === 'login' || section === 'register' ? 'auth' : section}>
          <Route path="/" element={<Landing />} />
          <Route path="/live" element={<LivePage />} />
          <Route path="/login" element={<AuthPage mode="login" />} />
          <Route path="/register" element={<AuthPage mode="register" />} />

          <Route path="/citizen" element={<RequireRole role="CITIZEN"><CitizenLayout /></RequireRole>}>
            <Route index element={<CitizenHome />} />
            <Route path="register" element={<RegisterWizard />} />
            <Route path="profiles/:id/edit" element={<RegisterWizard />} />
            <Route path="track" element={<Tracker />} />
            <Route path="track/:id" element={<Tracker />} />
          </Route>

          <Route path="/volunteer" element={<RequireRole role="VOLUNTEER"><VolunteerLayout /></RequireRole>}>
            <Route index element={<VolunteerHome />} />
            <Route path="setup" element={<VolunteerSetup />} />
            <Route path="mission/:id" element={<Mission />} />
          </Route>

          <Route path="/admin" element={<RequireRole role="ADMIN"><AdminLayout /></RequireRole>}>
            <Route index element={<Dashboard />} />
            <Route path="map" element={<LiveMapPage />} />
            <Route path="requests" element={<RequestsPage />} />
            <Route path="people" element={<PeoplePage />} />
            <Route path="volunteers" element={<VolunteersPage />} />
            <Route path="shelters" element={<SheltersPage />} />
            <Route path="alerts" element={<AlertsPage />} />
            <Route path="analytics" element={<AnalyticsPage />} />
            <Route path="activity" element={<ActivityPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AnimatePresence>
    </Suspense>
    </ScreenErrorBoundary>
  );
}
