import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { History, LayoutDashboard, Menu, PlusCircle, X } from 'lucide-react';
import { Logo } from '@/components/ui/Logo';
import { Alert } from '@/components/ui/Feedback';
import { Button } from '@/components/ui/Button';
import { useProjects } from '@/context/ProjectContext';
import { cn } from '@/lib/utils';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/new', label: 'New Stress Test', icon: PlusCircle },
  { to: '/history', label: 'Project History', icon: History },
];

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav aria-label="Main" className="flex flex-col gap-1">
      {NAV.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
              isActive ? 'bg-electric-500/15 text-white shadow-[inset_2px_0_0_#2b8cff]' : 'text-ink-300 hover:bg-ink-700/60 hover:text-white',
            )
          }
        >
          <Icon className="h-4 w-4" aria-hidden />
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

export function AppShell() {
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();
  const { error, notice, dismissNotice, reload, projects } = useProjects();

  useEffect(() => { setOpen(false); window.scrollTo({ top: 0 }); }, [pathname]);

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen flex-col border-r border-ink-700 bg-ink-950/60 p-5 lg:flex">
        <Logo />
        <div className="mt-8 flex-1"><NavList /></div>
        <div className="rounded-lg border border-ink-700 bg-ink-850 p-3 text-xs text-ink-300">
          <p className="font-mono text-[11px] uppercase tracking-wider text-ink-400">Saved projects</p>
          <p className="mt-1 font-display text-2xl text-white">{projects.length}</p>
          <p className="mt-2 text-ink-400">Arasto Dynamics</p>
        </div>
      </aside>

      <div className="min-w-0">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-ink-700 bg-ink-900/90 px-4 py-3 backdrop-blur lg:hidden">
          <Logo />
          <button aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded-lg p-2 text-ink-200 hover:bg-ink-700">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>
        {open && (
          <div className="border-b border-ink-700 bg-ink-900 p-3 lg:hidden animate-fadeUp">
            <NavList onNavigate={() => setOpen(false)} />
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          {error && (
            <Alert tone="error" title="Could not load your projects" className="mb-6" action={<Button size="sm" variant="secondary" onClick={() => void reload()}>Retry</Button>}>
              {error}
            </Alert>
          )}
          {notice && <Alert tone="info" className="mb-6" onDismiss={dismissNotice}>{notice}</Alert>}
          <div key={pathname} className="animate-fadeUp"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
