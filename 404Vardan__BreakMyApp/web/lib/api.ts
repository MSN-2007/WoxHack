// Talks to the BreakMyApp backend (port 8100, or the hosted lab). Every number on screen comes from here.
// If the backend can't be reached, reads fall back to a real recorded run (see recorded.ts).
import { isRecorded, liveSeen, markLive, recordedArtifact, recordedFrame, recordedGet, RecordedReadOnly, setRecorded } from "./recorded";

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8100";
export const DEMO_URL = process.env.NEXT_PUBLIC_DEMO_URL ?? "http://127.0.0.1:8000";

export type Severity = "critical" | "high" | "medium" | "low";
export type Health = { score: number; open: Record<Severity, number>; formula: string };
export type Counts = { confirmed: number; suspected: number; discarded: number; errors: number };

export type Mission = {
  id: string;
  target_url: string;
  mission_type: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  health: Health | null;
  counts: Counts | null;
  untested?: { what: string; reason: string }[] | null;
  stats?: Record<string, number> | null;
  budget?: Record<string, number> | null;
  error?: string | null;
  is_demo: number;
  busy?: string | null;
};

export type Bug = {
  uid: string;
  bug_no: string;
  id: string;
  mission_id: string;
  rule: string;
  title: string;
  severity: Severity;
  status: string;
  persona: string;
  persona_name: string;
  location: string;
  field: string | null;
  endpoint: string | null;
  expected: string;
  actual: string;
  steps: string[];
  evidence: {
    screenshot: string | null;
    trace: string | null;
    network: { method: string; path: string; status: number }[];
    console: string[];
    detail: string;
  };
  reproduced: string;
  impact: string;
  fix_prompt: string;
  explanation: string | null;
  signature: string;
  occurrences: number;
  found_at: string;
  retest_status: string | null;
  retest?: { status: string; reproduced: string; at: string; screenshot?: string };
  history?: { at: string; event: string; reproduced: string }[];
  retests?: { started_at: string; finished_at: string; result: string; runs: { reproduced: string } }[];
};

export type MapNode = { kind: string; key: string; label: string; status: string; source: string; meta: Record<string, unknown> };
export type AppMap = { nodes: MapNode[]; edges: { from: string; to: string; kind: string }[] };

export type Scoreboard = {
  available: boolean;
  message?: string;
  run_id?: string;
  run_at?: string;
  planted?: number;
  found?: number;
  false_alarms?: number;
  reproduced_twice?: number;
  missed?: string[];
};

export type BirthPrompt = {
  bug_id: string; rule: string; confidence: "Exact match" | "Likely" | "Not found"; source: string | null;
  code: { file: string; start: number; end: number } | null; prompt: string | null; at: string | null;
  said: string[]; missing: string[]; patched: string | null;
};
export type Vaccine = { file: string; why: string; exists: boolean; sentence: string | null; line: string | null;
  preview: string | null; already: boolean; added?: boolean };
export type Promise_ = { id: string; kind: string; value: number; quote: string; page: string; testable: boolean;
  status: "found" | "kept" | "broken" | "untested"; reason?: string; bug_id?: string | null; contract?: string };
export type ProjectRisk = { id: string; path: string; prompts: number; with_edits: number; has_history?: boolean; has_git?: boolean;
  risky: { prompt: string; at: string; topics: string[]; files: string[]; routes: string[] }[];
  health: { topic: string; prompts: number; unguarded: number; line: string }[]; risky_routes: string[] };
export type LabResult = { id: string; name: string; summary: string; error?: boolean; pages: string[];
  findings: { severity: "high" | "medium" | "low" | "info"; page: string; what: string; detail: string }[] };
export type DuelState = { id: string | null; running: boolean; seconds_left: number; join_url: string; mission_id: string | null;
  events: { side: "human" | "ai"; bug: string; nickname: string; at: number }[];
  score: { human: number; ai: number }; planted: Record<string, string> };

export type LiveEvent = { id: number; type: string; seq?: number; payload: Record<string, unknown>; at?: string };

export class ApiError extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const write = (init?.method ?? "GET") !== "GET";
  if (isRecorded()) {
    if (write) throw new RecordedReadOnly();
    return (await recordedGet(path)) as T;
  }
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, { cache: "no-store", signal: AbortSignal.timeout(write ? 60000 : 30000), ...init });
  } catch (e) {
    if (e instanceof DOMException && e.name === "TimeoutError") throw new ApiError("The lab is taking too long to answer. Try again in a moment.");
    // Fall back to the recording only if the live lab never answered in this tab; a short outage
    // later (a restart) shows the normal error instead of quietly switching to old data.
    if (!write && !liveSeen()) {
      try {
        const data = (await recordedGet(path)) as T;
        setRecorded(true);
        return data;
      } catch { /* no recording: fall through to the real error */ }
    }
    throw new ApiError("Backend not reachable. Start it with: uvicorn server.main:app --port 8100");
  }
  markLive();
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(typeof data.detail === "string" ? data.detail : `Request failed (${res.status})`);
  return data as T;
}

const post = <T>(path: string, body?: unknown) =>
  call<T>(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });

export const api = {
  missions: () => call<Mission[]>("/api/missions"),
  mission: (id: string) => call<Mission>(`/api/missions/${id}`),
  map: (id: string) => call<AppMap>(`/api/missions/${id}/map`),
  bugs: (q: { mission_id?: string; status?: string } = {}) =>
    call<Bug[]>(`/api/bugs?${new URLSearchParams(Object.entries(q).filter(([, v]) => v) as string[][])}`),
  bug: (uid: string) => call<Bug>(`/api/bugs/${uid}`),
  scoreboard: () => call<Scoreboard>("/api/scoreboard"),
  start: (body: {
    target_url: string;
    mission_type: string;
    personas: string[];
    owner_confirmed: boolean;
    budget: Record<string, number | undefined>;
    project_id?: string | null;
    labs?: string[];
    login?: { url: string; username: string; password: string } | null;
  }) => post<{ id: string }>("/api/missions", body),
  connectProject: (path: string) => post<{ id: string; path: string; prompts: number; risky: number; has_history: boolean; has_git: boolean }>("/api/projects/connect", { path }),
  promptRisk: (id: string) => call<ProjectRisk>(`/api/projects/${id}/prompt-risk`),
  birthPrompt: (uid: string) => call<BirthPrompt>(`/api/bugs/${uid}/birth-prompt`),
  vaccine: (uid: string) => call<Vaccine>(`/api/bugs/${uid}/vaccine`),
  applyVaccine: (uid: string) => post<Vaccine>(`/api/bugs/${uid}/vaccine/apply`),
  promises: (id: string) => call<{ available: boolean; promises: Promise_[] }>(`/api/missions/${id}/promises`),
  labs: (id: string) => call<{ labs: LabResult[] }>(`/api/missions/${id}/labs`),
  duelState: () => call<DuelState>("/api/duel/state"),
  duelStart: (seconds: number) => post<DuelState>("/api/duel/start", { seconds }),
  duelReset: () => post("/api/duel/reset"),
  cancel: (id: string) => post(`/api/missions/${id}/cancel`),
  retestAll: (id: string) => post(`/api/missions/${id}/retest-all`),
  retest: (uid: string) => post(`/api/bugs/${uid}/retest`),
  demoFix: (uid: string) => post<{ planted_bug: string }>(`/api/bugs/${uid}/demo-fix`),
  demoReset: () => post("/api/demo/reset"),
};

export const artifact = (path: string | null | undefined) =>
  path ? (isRecorded() ? recordedArtifact(path) : `${API}/api/artifacts/${path}`) : null;
/** A bug's reel (16:9 or 9:16). In a recorded run it comes from the recording, if one was exported. */
export const reelUrl = (b: Bug, format: "16x9" | "9x16") => {
  if (isRecorded()) {
    const dir = (b.evidence.screenshot ?? b.evidence.trace ?? "").split("/").slice(0, -1).join("/");
    return dir ? `/recorded/artifacts/${dir}/reel_${format}.mp4` : null;
  }
  return `${API}/api/bugs/${b.uid}/reel?format=${format}`;
};
export const frameUrl = (id: string, n: number) =>
  isRecorded() ? recordedFrame(n) : `${API}/api/missions/${id}/frames/latest?n=${n}`;

export async function latestMissionId(): Promise<string | null> {
  const list = await api.missions();
  return list[0]?.id ?? null;
}

export const FINISHED = new Set(["completed", "cancelled", "failed"]);

export function bugState(b: Bug): "fixed" | "broken" | "inconclusive" | "suspected" {
  if (b.retest_status === "fixed") return "fixed";
  if (b.retest_status === "inconclusive") return "inconclusive";
  if (b.status === "suspected") return "suspected";
  return "broken";
}

export function elapsed(from: string, to?: string | null) {
  const s = Math.max(0, Math.round(((to ? Date.parse(to) : Date.now()) - Date.parse(from)) / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
