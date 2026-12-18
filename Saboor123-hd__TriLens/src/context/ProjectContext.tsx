import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { StorageError, storage } from '@/lib/storage';
import { hasErrors, normalizeInput, validateInput } from '@/lib/validation';
import { sleep, uid } from '@/lib/utils';
import type { Project, ProjectInput, TestModeId } from '@/types';

type LoadState = 'loading' | 'ready' | 'error';

interface ProjectContextValue {
  projects: Project[];
  activeProjectId: string | null;
  sessionStartedAt: string;
  loadState: LoadState;
  /** Fatal load error (storage unavailable). */
  error: string | null;
  /** Non-fatal notice, e.g. some saved entries were unreadable. */
  notice: string | null;
  dismissNotice: () => void;
  createProject: (input: ProjectInput, mode: TestModeId) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  setActiveProject: (id: string | null) => void;
  getProject: (id: string) => Project | undefined;
  reload: () => Promise<void>;
}

const Ctx = createContext<ProjectContextValue | null>(null);

/** Minimum time the saving state is shown so it is perceivable, not a flicker. */
const MIN_SAVE_MS = 450;

export function ProjectProvider({ children }: { children: ReactNode }) {
  const [projects, setProjects] = useState<Project[]>([]);
  const [session, setSession] = useState(() => storage.getSession());
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const { projects: loaded, skipped } = await storage.loadProjects();
      setProjects(loaded);
      setError(null);
      setLoadState('ready');
      if (skipped > 0) {
        setNotice(`${skipped} saved ${skipped === 1 ? 'entry' : 'entries'} could not be read and ${skipped === 1 ? 'was' : 'were'} skipped.`);
      }
    } catch (e) {
      setError(e instanceof StorageError ? e.message : 'Failed to load saved projects.');
      setLoadState('error');
    }
  }, []);

  useEffect(() => { storage.saveSession(session); // persist session start on first load
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    void reload();
    // Keep multiple tabs in sync.
    const onStorage = (e: StorageEvent) => { if (e.key?.startsWith('trilens:v1:')) void reload(); };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [reload]);

  const setActiveProject = useCallback((id: string | null) => {
    setSession((prev) => {
      const next = { ...prev, activeProjectId: id };
      storage.saveSession(next);
      return next;
    });
  }, []);

  const createProject = useCallback(async (rawInput: ProjectInput, mode: TestModeId) => {
    const input = normalizeInput(rawInput);
    if (hasErrors(validateInput(input))) throw new Error('Please fix the highlighted fields before submitting.');

    const now = new Date().toISOString();
    const project: Project = {
      id: uid('prj'),
      input,
      createdAt: now,
      updatedAt: now,
      session: { id: uid('ses'), status: 'awaiting_analysis', mode, createdAt: now },
    };
    await Promise.all([storage.saveProject(project), sleep(MIN_SAVE_MS)]);
    setProjects((prev) => [project, ...prev.filter((p) => p.id !== project.id)]);
    setActiveProject(project.id);
    storage.clearDraft();
    return project;
  }, [setActiveProject]);

  const deleteProject = useCallback(async (id: string) => {
    await storage.deleteProject(id);
    setProjects((prev) => prev.filter((p) => p.id !== id));
    setSession((prev) => {
      if (prev.activeProjectId !== id) return prev;
      const next = { ...prev, activeProjectId: null };
      storage.saveSession(next);
      return next;
    });
  }, []);

  const getProject = useCallback((id: string) => projects.find((p) => p.id === id), [projects]);

  const value = useMemo<ProjectContextValue>(
    () => ({
      projects,
      activeProjectId: session.activeProjectId,
      sessionStartedAt: session.startedAt,
      loadState,
      error,
      notice,
      dismissNotice: () => setNotice(null),
      createProject,
      deleteProject,
      setActiveProject,
      getProject,
      reload,
    }),
    [projects, session, loadState, error, notice, createProject, deleteProject, setActiveProject, getProject, reload],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useProjects(): ProjectContextValue {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useProjects must be used inside <ProjectProvider>');
  return ctx;
}
