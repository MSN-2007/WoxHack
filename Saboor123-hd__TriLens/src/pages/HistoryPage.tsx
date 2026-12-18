import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Trash2, FolderOpen, PlusCircle } from 'lucide-react';
import { TEST_MODES, getMode } from '@/constants/modes';
import { useProjects } from '@/context/ProjectContext';
import { StorageError } from '@/lib/storage';
import { Alert, EmptyState, Skeleton } from '@/components/ui/Feedback';
import { Button, ButtonLink } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { formatDate } from '@/lib/utils';
import type { TestModeId } from '@/types';

export default function HistoryPage() {
  const { projects, loadState, deleteProject } = useProjects();
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<TestModeId | 'all'>('all');
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return projects.filter(
      (p) =>
        (mode === 'all' || p.session.mode === mode) &&
        (!q || p.input.name.toLowerCase().includes(q) || p.input.problemStatement.toLowerCase().includes(q)),
    );
  }, [projects, query, mode]);

  const remove = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      await deleteProject(id);
      setConfirmId(null);
    } catch (e) {
      setError(e instanceof StorageError ? e.message : 'Could not delete the project.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-electric-400">Archive</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white">Project History</h1>
        </div>
        <ButtonLink to="/new" icon={<PlusCircle className="h-4 w-4" />}>New stress test</ButtonLink>
      </div>

      {error && <Alert tone="error" onDismiss={() => setError(null)}>{error}</Alert>}

      {loadState === 'loading' ? (
        <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-24" />)}</div>
      ) : projects.length === 0 ? (
        <EmptyState
          icon={<FolderOpen className="h-5 w-5" />}
          title="Nothing here yet"
          description="Projects you submit are saved in this browser and listed here."
          action={<ButtonLink to="/new">Submit your first idea</ButtonLink>}
        />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-400" aria-hidden />
              <input
                type="search"
                aria-label="Search projects"
                placeholder="Search by name or problem…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="h-10 w-full rounded-lg border border-ink-600 bg-ink-900/80 pl-9 pr-3 text-sm text-ink-100 placeholder:text-ink-400 focus:border-electric-500 focus:outline-none focus:ring-2 focus:ring-electric-500/30"
              />
            </div>
            <select
              aria-label="Filter by mode"
              value={mode}
              onChange={(e) => setMode(e.target.value as TestModeId | 'all')}
              className="h-10 rounded-lg border border-ink-600 bg-ink-900/80 px-3 text-sm text-ink-100 focus:border-electric-500 focus:outline-none"
            >
              <option value="all">All modes</option>
              {TEST_MODES.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>

          {filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-ink-300">No projects match your filters.</p>
          ) : (
            <ul className="space-y-3">
              {filtered.map((p) => (
                <li key={p.id}>
                  <Card className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <Link to={`/results/${p.id}`} className="font-display text-lg font-semibold text-white hover:text-electric-300">{p.input.name}</Link>
                      <p className="mt-1 line-clamp-1 text-sm text-ink-300">{p.input.problemStatement}</p>
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-ink-400">
                        <StatusBadge status={p.session.status} />
                        <span>{getMode(p.session.mode).name}</span>
                        <span aria-hidden>·</span>
                        <span className="font-mono">{formatDate(p.createdAt)}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {confirmId === p.id ? (
                        <>
                          <Button size="sm" variant="danger" loading={busyId === p.id} onClick={() => void remove(p.id)}>Confirm delete</Button>
                          <Button size="sm" variant="ghost" onClick={() => setConfirmId(null)} disabled={busyId === p.id}>Cancel</Button>
                        </>
                      ) : (
                        <>
                          <ButtonLink to={`/results/${p.id}`} size="sm" variant="secondary">Open</ButtonLink>
                          <Button size="sm" variant="ghost" aria-label={`Delete ${p.input.name}`} onClick={() => setConfirmId(p.id)}><Trash2 className="h-4 w-4" /></Button>
                        </>
                      )}
                    </div>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
