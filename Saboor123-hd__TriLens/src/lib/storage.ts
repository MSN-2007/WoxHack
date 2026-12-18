import { isModeId } from '@/constants/modes';
import type { Project, ProjectInput, TestModeId } from '@/types';
import { EMPTY_INPUT } from '@/constants/fields';

/**
 * Persistence layer. Hour 1 stores data in the browser (localStorage).
 * Every method is async so this module can later be swapped for a real
 * API without touching the UI.
 */
const KEYS = {
  projects: 'trilens:v1:projects',
  session: 'trilens:v1:session',
  draft: 'trilens:v1:draft',
  corrupt: 'trilens:v1:projects:corrupt-backup',
} as const;

export class StorageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StorageError';
  }
}

export interface LoadResult {
  projects: Project[];
  /** Number of stored entries that could not be read and were skipped. */
  skipped: number;
}

export interface SessionRecord {
  startedAt: string;
  activeProjectId: string | null;
}

export interface Draft {
  input: ProjectInput;
  mode: TestModeId;
}

const isStr = (v: unknown): v is string => typeof v === 'string';

function isProject(v: unknown): v is Project {
  if (!v || typeof v !== 'object') return false;
  const p = v as Project;
  if (!isStr(p.id) || !isStr(p.createdAt) || !isStr(p.updatedAt)) return false;
  if (!p.input || !p.session) return false;
  if (!Object.keys(EMPTY_INPUT).every((k) => isStr((p.input as unknown as Record<string, unknown>)[k]))) return false;
  return isStr(p.session.id) && isStr(p.session.status) && isModeId(p.session.mode);
}

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    throw new StorageError('Browser storage is unavailable. Check that cookies/site data are enabled and you are not in a restricted private window.');
  }
}

function write(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch (e) {
    const quota = e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22);
    throw new StorageError(
      quota
        ? 'Browser storage is full. Delete some old projects and try again.'
        : 'Could not save to browser storage. Your project was not saved.',
    );
  }
}

function readProjects(): LoadResult {
  const raw = read(KEYS.projects);
  if (!raw) return { projects: [], skipped: 0 };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    // Keep the unreadable data so nothing is silently destroyed.
    try { window.localStorage.setItem(KEYS.corrupt, raw); } catch { /* ignore */ }
    window.localStorage.removeItem(KEYS.projects);
    return { projects: [], skipped: 1 };
  }
  if (!Array.isArray(parsed)) return { projects: [], skipped: 1 };
  const projects = parsed.filter(isProject);
  return { projects, skipped: parsed.length - projects.length };
}

export const storage = {
  async loadProjects(): Promise<LoadResult> {
    return readProjects();
  },

  async saveProject(project: Project): Promise<void> {
    const { projects } = readProjects();
    const next = [project, ...projects.filter((p) => p.id !== project.id)];
    write(KEYS.projects, JSON.stringify(next));
  },

  async deleteProject(id: string): Promise<void> {
    const { projects } = readProjects();
    write(KEYS.projects, JSON.stringify(projects.filter((p) => p.id !== id)));
  },

  /* ---- session ---- */
  getSession(): SessionRecord {
    try {
      const raw = read(KEYS.session);
      if (raw) {
        const s = JSON.parse(raw) as SessionRecord;
        if (isStr(s.startedAt)) return { startedAt: s.startedAt, activeProjectId: isStr(s.activeProjectId) ? s.activeProjectId : null };
      }
    } catch { /* fall through to a fresh session */ }
    return { startedAt: new Date().toISOString(), activeProjectId: null };
  },

  saveSession(session: SessionRecord): void {
    try { write(KEYS.session, JSON.stringify(session)); } catch { /* session is non-critical */ }
  },

  /* ---- unsent form draft ---- */
  loadDraft(): Draft | null {
    try {
      const raw = read(KEYS.draft);
      if (!raw) return null;
      const d = JSON.parse(raw) as Draft;
      if (!d.input || !isModeId(d.mode)) return null;
      const input = { ...EMPTY_INPUT };
      (Object.keys(input) as Array<keyof ProjectInput>).forEach((k) => {
        if (isStr(d.input[k])) input[k] = d.input[k];
      });
      return { input, mode: d.mode };
    } catch {
      return null;
    }
  },

  saveDraft(draft: Draft): void {
    try { window.localStorage.setItem(KEYS.draft, JSON.stringify(draft)); } catch { /* drafts are best-effort */ }
  },

  clearDraft(): void {
    try { window.localStorage.removeItem(KEYS.draft); } catch { /* ignore */ }
  },
};

export const STORAGE_KEYS = KEYS;
