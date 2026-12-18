import { Outlet } from 'react-router-dom';
import { Logo } from '@/components/ui/Logo';
import { ButtonLink } from '@/components/ui/Button';
import { ArrowRight } from 'lucide-react';

export function PublicLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-ink-700/60 bg-ink-900/80 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Logo />
          <nav className="flex items-center gap-2" aria-label="Primary">
            <a href="/#lenses" className="hidden px-3 text-sm text-ink-300 hover:text-white sm:block">Lenses</a>
            <a href="/#modes" className="hidden px-3 text-sm text-ink-300 hover:text-white sm:block">Modes</a>
            <ButtonLink to="/dashboard" variant="secondary" size="sm">Dashboard</ButtonLink>
            <ButtonLink to="/new" size="sm" icon={<ArrowRight className="h-4 w-4" />} className="flex-row-reverse">Start test</ButtonLink>
          </nav>
        </div>
      </header>
      <div className="flex-1"><Outlet /></div>
      <footer className="border-t border-ink-700/60 py-8">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-sm text-ink-400 sm:flex-row sm:px-6">
          <p>© {new Date().getFullYear()} Arasto Dynamics · TriLens AI</p>
          <p className="italic">Not just fixing problems, but helping build stronger solutions.</p>
        </div>
      </footer>
    </div>
  );
}
