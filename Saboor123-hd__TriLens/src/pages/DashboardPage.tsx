import { FolderOpen, PlusCircle } from 'lucide-react';
import { LENSES, LENS_STYLE } from '@/constants/lenses';
import { useProjects } from '@/context/ProjectContext';
import { ProjectCard } from '@/components/ProjectCard';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState, Skeleton } from '@/components/ui/Feedback';
import { LensIcon } from '@/components/ui/LensIcon';
import { cn, formatDate } from '@/lib/utils';

export default function DashboardPage() {
  const { projects, loadState, activeProjectId, sessionStartedAt } = useProjects();
  const active = projects.find((p) => p.id === activeProjectId);
  const pending = projects.filter((p) => p.session.status === 'awaiting_analysis').length;

  return (
    <div className="space-y-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">Command center</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Dashboard</h1>
        </div>
        <ButtonLink to="/new" icon={<PlusCircle className="h-4 w-4" />}>New stress test</ButtonLink>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          { label: 'Projects saved', value: loadState === 'loading' ? '–' : projects.length },
          { label: 'Awaiting analysis', value: loadState === 'loading' ? '–' : pending },
          { label: 'Session started', value: formatDate(sessionStartedAt), small: true },
        ].map((s) => (
          <Card key={s.label} className="p-5">
            <p className="text-xs uppercase tracking-wider text-ink-400">{s.label}</p>
            <p className={cn('mt-2 font-display font-semibold text-white', s.small ? 'text-base' : 'text-3xl')}>{s.value}</p>
          </Card>
        ))}
      </div>

      {active && (
        <section aria-labelledby="active-h">
          <h2 id="active-h" className="mb-3 font-display text-lg font-semibold text-white">Active session</h2>
          <ProjectCard project={active} />
        </section>
      )}

      <section aria-labelledby="recent-h">
        <div className="mb-3 flex items-center justify-between">
          <h2 id="recent-h" className="font-display text-lg font-semibold text-white">Recent projects</h2>
          {projects.length > 3 && <ButtonLink to="/history" variant="ghost" size="sm">View all</ButtonLink>}
        </div>
        {loadState === 'loading' ? (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-40" />)}</div>
        ) : projects.length === 0 ? (
          <EmptyState
            icon={<FolderOpen className="h-5 w-5" />}
            title="No projects yet"
            description="Submit your first idea to create a saved project session."
            action={<ButtonLink to="/new">Start a stress test</ButtonLink>}
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {projects.slice(0, 3).map((p) => <ProjectCard key={p.id} project={p} />)}
          </div>
        )}
      </section>

      <section aria-labelledby="lens-h">
        <h2 id="lens-h" className="mb-3 font-display text-lg font-semibold text-white">Evaluation lenses</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {LENSES.map((l) => (
            <Card key={l.id} className={cn('flex items-start gap-3 p-4', LENS_STYLE[l.id].border)}>
              <span className={cn('mt-0.5', LENS_STYLE[l.id].text)}><LensIcon id={l.id} /></span>
              <div>
                <p className="font-medium text-white">{l.name}</p>
                <p className="text-sm text-ink-300">{l.question}</p>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
