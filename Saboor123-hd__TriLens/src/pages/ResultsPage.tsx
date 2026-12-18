import { useEffect } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, Hourglass, SearchX } from 'lucide-react';
import { FIELDS } from '@/constants/fields';
import { LENSES, LENS_STYLE } from '@/constants/lenses';
import { getMode } from '@/constants/modes';
import { useProjects } from '@/context/ProjectContext';
import { Alert, EmptyState, Skeleton } from '@/components/ui/Feedback';
import { ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { LensIcon } from '@/components/ui/LensIcon';
import { cn, formatDate } from '@/lib/utils';

export default function ResultsPage() {
  const { id = '' } = useParams();
  const location = useLocation();
  const { getProject, loadState, setActiveProject, activeProjectId } = useProjects();
  const project = getProject(id);
  const justCreated = (location.state as { justCreated?: boolean } | null)?.justCreated;

  useEffect(() => {
    if (project && activeProjectId !== project.id) setActiveProject(project.id);
  }, [project, activeProjectId, setActiveProject]);

  if (loadState === 'loading') {
    return <div className="space-y-4"><Skeleton className="h-10 w-64" /><Skeleton className="h-40" /><Skeleton className="h-64" /></div>;
  }
  if (!project) {
    return (
      <EmptyState
        icon={<SearchX className="h-5 w-5" />}
        title="Project not found"
        description="This project does not exist in this browser. It may have been deleted, or it was created on another device."
        action={<ButtonLink to="/history">Go to Project History</ButtonLink>}
      />
    );
  }

  const mode = getMode(project.session.mode);
  const activeLenses = LENSES.filter((l) => mode.lenses.includes(l.id));

  return (
    <div className="space-y-8">
      <Link to="/history" className="inline-flex items-center gap-1.5 text-sm text-ink-300 hover:text-white"><ArrowLeft className="h-4 w-4" /> Project History</Link>

      {justCreated && <Alert tone="success" title="Project saved">Your project session was created and saved in this browser. It will still be here after a refresh.</Alert>}

      <header className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">Results</p>
          <h1 className="mt-2 break-words font-display text-3xl font-bold text-white">{project.input.name}</h1>
          <p className="mt-2 text-sm text-ink-300">{mode.name} · created {formatDate(project.createdAt)}</p>
        </div>
        <StatusBadge status={project.session.status} />
      </header>

      <Card className="flex items-start gap-4 border-electric-500/30 p-5">
        <span className="mt-0.5 text-electric-400"><Hourglass className="h-5 w-5" aria-hidden /></span>
        <div>
          <h2 className="font-display font-semibold text-white">No analysis has been run yet</h2>
          <p className="mt-1 text-sm text-ink-300">
            This project is saved and its session is ready. The AI agents are not connected in this version, so no findings, scores or recommendations exist for it. Results will appear here once the analysis engine is added.
          </p>
        </div>
      </Card>

      <section aria-labelledby="lens-h">
        <h2 id="lens-h" className="mb-3 font-display text-lg font-semibold text-white">Lenses for this session</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {activeLenses.map((l) => {
            const s = LENS_STYLE[l.id];
            return (
              <Card key={l.id} className={cn('p-5', s.border)}>
                <div className={cn('flex items-center gap-2 font-medium', s.text)}><LensIcon id={l.id} /> {l.name}</div>
                <p className="mt-2 text-sm text-ink-300">{l.question}</p>
                <p className="mt-4 rounded-md border border-dashed border-ink-500 px-3 py-2 text-xs text-ink-400">Not analysed yet</p>
              </Card>
            );
          })}
        </div>
      </section>

      <section aria-labelledby="sub-h">
        <h2 id="sub-h" className="mb-3 font-display text-lg font-semibold text-white">Submitted details</h2>
        <Card className="divide-y divide-ink-700">
          {FIELDS.map((f) => (
            <div key={f.key} className="grid gap-1 p-4 sm:grid-cols-[200px_1fr] sm:gap-4">
              <dt className="text-sm font-medium text-ink-300">{f.label}</dt>
              <dd className="whitespace-pre-wrap break-words text-sm text-ink-100">{project.input[f.key] || <span className="text-ink-400">Not provided</span>}</dd>
            </div>
          ))}
        </Card>
      </section>

      <section aria-labelledby="ses-h">
        <h2 id="ses-h" className="mb-3 font-display text-lg font-semibold text-white">Session</h2>
        <Card className="grid gap-3 p-4 font-mono text-xs text-ink-300 sm:grid-cols-3">
          <p><span className="text-ink-400">Project ID</span><br />{project.id}</p>
          <p><span className="text-ink-400">Session ID</span><br />{project.session.id}</p>
          <p><span className="text-ink-400">Updated</span><br />{formatDate(project.updatedAt)}</p>
        </Card>
      </section>
    </div>
  );
}
