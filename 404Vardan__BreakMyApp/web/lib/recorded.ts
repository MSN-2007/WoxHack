// Recorded run: when the live lab can't be reached, the dashboard replays one real test
// exported by tools/export_recording.py into /public/recorded. It is always labelled on screen.
import type { AppMap, Bug, LiveEvent, Mission, Scoreboard } from "./api";

type Bundle = {
  mission_id: string;
  recorded_at: string;
  frame_step: number;
  missions: Mission[];
  mission: Mission;
  map: AppMap;
  bugs: Bug[];
  bug_details: Record<string, Bug>;
  scoreboard: Scoreboard;
  promises?: import("./api").Promise_[];
  labs?: import("./api").LabResult[];
};
type RecordedEvent = LiveEvent & { t: number };

const KEY = "bma-recorded";
let bundle: Promise<Bundle> | null = null;
const listeners = new Set<(on: boolean) => void>();

export function isRecorded(): boolean {
  return typeof window !== "undefined" && sessionStorage.getItem(KEY) === "1";
}

export const liveSeen = () => typeof window !== "undefined" && sessionStorage.getItem("bma-live") === "1";
export const markLive = () => { if (typeof window !== "undefined") sessionStorage.setItem("bma-live", "1"); };

export function setRecorded(on: boolean) {
  if (typeof window === "undefined") return;
  if (on) sessionStorage.setItem(KEY, "1");
  else sessionStorage.removeItem(KEY);
  listeners.forEach((l) => l(on));
}

export function onRecordedChange(fn: (on: boolean) => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}

export function loadBundle(): Promise<Bundle> {
  bundle ??= fetch("/recorded/bundle.json").then((r) => {
    if (!r.ok) throw new Error("No recorded run available");
    return r.json();
  });
  return bundle;
}

export class RecordedReadOnly extends Error {
  constructor() {
    super("This is a recorded run, so nothing can be started or changed. Try the live lab again from the banner.");
  }
}

/** Answers a GET the same way the backend would, from the recording. */
export async function recordedGet(path: string): Promise<unknown> {
  const b = await loadBundle();
  const [p, query] = path.split("?");
  const q = new URLSearchParams(query ?? "");
  const id = b.mission_id;
  if (p === "/api/missions") return b.missions;
  if (p === "/api/scoreboard") return b.scoreboard;
  if (p === "/api/health") return { ok: true, recorded: true };
  if (p === `/api/missions/${id}`) return b.mission;
  if (p === `/api/missions/${id}/map`) return b.map;
  if (p === `/api/missions/${id}/labs`) return { labs: b.labs ?? [] };
  if (p === `/api/missions/${id}/promises`) return { available: !!b.promises, promises: b.promises ?? [] };
  if (p === "/api/bugs") {
    return b.bugs.filter((bug) => (!q.get("mission_id") || bug.mission_id === q.get("mission_id"))
      && (!q.get("status") || bug.status === q.get("status")));
  }
  const bug = p.match(/^\/api\/bugs\/([^/]+)$/);
  if (bug && b.bug_details[decodeURIComponent(bug[1])]) return b.bug_details[decodeURIComponent(bug[1])];
  throw new Error("That page isn't part of the recorded run.");
}

export function recordedArtifact(path: string): string | null {
  return path.endsWith(".zip") ? null : `/recorded/artifacts/${path}`;
}

let frameStep = 2;
export function recordedFrame(n: number): string {
  const k = Math.max(1, n - ((n - 1) % frameStep));
  return `/recorded/frames/${k}.jpg`;
}

/** Plays the recorded events back in order, with long pauses shortened. Returns a stop function. */
export function replayEvents(onEvent: (e: LiveEvent) => void, onDone?: () => void): () => void {
  let stopped = false;
  const timers: ReturnType<typeof setTimeout>[] = [];
  Promise.all([loadBundle(), fetch("/recorded/events.json").then((r) => r.json() as Promise<RecordedEvent[]>)])
    .then(([b, events]) => {
      frameStep = b.frame_step || 2;
      let clock = 0;
      let last = 0;
      for (const e of events) {
        clock += Math.min(Math.max(e.t - last, 0), 1.2) * 450;   // about 2x speed, no long waits
        last = e.t;
        timers.push(setTimeout(() => !stopped && onEvent(e), clock));
      }
      timers.push(setTimeout(() => !stopped && onDone?.(), clock + 50));
    })
    .catch(() => onDone?.());
  return () => {
    stopped = true;
    timers.forEach(clearTimeout);
  };
}
