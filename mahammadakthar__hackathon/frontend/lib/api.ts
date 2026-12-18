import type {
  AgentStatePayload,
  AnalyzeResponse,
  DashboardResponse,
  DemoPreset,
  LiveKitTokenResponse,
  PrepTask,
  ReportResponse,
  RoundType,
  SessionDetail,
  SessionScope,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function handleJson<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `Request failed (${res.status})`);
  }
  return res.json() as Promise<T>;
}

export async function fetchPresets(): Promise<DemoPreset[]> {
  const res = await fetch(`${API_BASE}/api/presets`, { cache: "no-store" });
  const data = await handleJson<{ presets: DemoPreset[] }>(res);
  return data.presets;
}

export async function analyzeResumeAndJd(params: {
  userId: string;
  resumeText: string;
  jdText: string;
  roundType: RoundType;
  scope: SessionScope;
  resumeFile?: File | null;
}): Promise<AnalyzeResponse> {
  const form = new FormData();
  form.append("user_id", params.userId);
  form.append("resume_text", params.resumeText);
  form.append("jd_text", params.jdText);
  form.append("round_type", params.roundType);
  form.append("scope", params.scope);
  if (params.resumeFile) {
    form.append("resume_file", params.resumeFile);
  }
  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: "POST",
    body: form,
  });
  return handleJson<AnalyzeResponse>(res);
}

export async function getLiveKitToken(params: {
  sessionId: string;
  userId: string;
  participantName?: string;
}): Promise<LiveKitTokenResponse> {
  const res = await fetch(`${API_BASE}/api/livekit-token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: params.sessionId,
      user_id: params.userId,
      participant_name: params.participantName,
    }),
  });
  return handleJson<LiveKitTokenResponse>(res);
}

export async function submitFallbackTurn(params: {
  sessionId: string;
  candidateAnswer: string;
  forcedMode?: "vague" | "strong" | "stuck";
}): Promise<{ ai_response: string; agent_state: AgentStatePayload; completed: boolean }> {
  const res = await fetch(`${API_BASE}/api/interview/turn`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: params.sessionId,
      candidate_answer: params.candidateAnswer,
      forced_mode: params.forcedMode,
    }),
  });
  return handleJson(res);
}

export async function fetchSession(sessionId: string): Promise<SessionDetail> {
  const res = await fetch(`${API_BASE}/api/sessions/${encodeURIComponent(sessionId)}`, {
    cache: "no-store",
  });
  return handleJson<SessionDetail>(res);
}

export async function generateReport(sessionId: string): Promise<ReportResponse> {
  const res = await fetch(`${API_BASE}/api/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ session_id: sessionId }),
  });
  return handleJson<ReportResponse>(res);
}

export async function fetchDashboard(userId: string): Promise<DashboardResponse> {
  const res = await fetch(`${API_BASE}/api/dashboard/${encodeURIComponent(userId)}`, {
    cache: "no-store",
  });
  return handleJson<DashboardResponse>(res);
}

export async function togglePrepTask(taskId: string, isCompleted: boolean): Promise<PrepTask> {
  const res = await fetch(`${API_BASE}/api/prep-tasks/${encodeURIComponent(taskId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ is_completed: isCompleted }),
  });
  return handleJson<PrepTask>(res);
}
