export type RoundType = "Technical" | "Behavioral" | "Mixed";
export type SessionScope = "combined" | "single";

export interface ExtractedProject {
  name: string;
  tech: string[];
  probe_hook: string;
}

export interface TopicItem {
  id: string;
  title: string;
  category: string;
  opening_question: string;
  starting_difficulty: number;
}

export interface MemoryItem {
  id?: string;
  skill_or_topic: string;
  mastery_score: number;
  times_tested?: number;
  is_recurring_gap: boolean;
  last_feedback?: string;
}

export interface AnalyzeResponse {
  session_id: string;
  user_id: string;
  resume_id: string;
  resume_text: string;
  target_role: string;
  ats_score: number;
  matched_keywords: string[];
  missing_keywords: string[];
  extracted_projects: ExtractedProject[];
  topic_queue: TopicItem[];
  memory_flags: MemoryItem[];
  llm_provider?: string;
}

export interface LiveKitTokenResponse {
  token: string | null;
  server_url: string;
  room_name: string;
  demo_mode: boolean;
  message?: string;
}

export interface AgentStatePayload {
  session_id: string;
  user_id?: string;
  topic_index: number;
  topic_title: string;
  difficulty: number;
  probe_count: number;
  action: string;
  quality: string;
  reason: string;
  completed_topics: string[];
  completed?: boolean;
  ai_question?: string | null;
}

export interface TurnRecord {
  id: string;
  session_id: string;
  turn_index: number;
  topic_title: string;
  ai_question: string;
  candidate_answer: string;
  answer_quality: "Strong" | "Vague" | "Stuck" | null;
  router_action: "PROBE_DEEPER" | "SCALE_UP" | "PIVOT_TOPIC" | null;
  router_reason: string | null;
  difficulty_level: number;
  probe_count: number;
}

export interface RubricScores {
  technical_depth: number;
  jd_alignment: number;
  problem_solving: number;
  communication: number;
  system_tradeoffs: number;
}

export interface CritiqueItem {
  topic: string;
  quote: string;
  status: "Strong" | "Vague" | "Gap";
  feedback: string;
  stronger_framing: string;
}

export interface PrepTask {
  id: string;
  user_id?: string;
  session_id?: string;
  priority: "High" | "Medium" | "Low";
  title: string;
  description: string;
  is_completed: boolean;
}

export interface SessionDetail {
  id: string;
  user_id: string;
  target_role: string;
  jd_text: string;
  round_type: RoundType;
  scope: SessionScope;
  ats_score: number;
  matched_keywords: string[];
  missing_keywords: string[];
  topic_queue: TopicItem[];
  extracted_projects?: ExtractedProject[];
  status: "planned" | "in_progress" | "completed";
  peak_difficulty: number;
  overall_score: number | null;
  verdict: string | null;
  rubric_scores: Partial<RubricScores>;
  critiques: CritiqueItem[];
  turns: TurnRecord[];
  prep_tasks: PrepTask[];
  resume_text?: string;
}

export interface ReportResponse {
  session_id: string;
  user_id: string;
  target_role: string;
  ats_score: number;
  peak_difficulty: number;
  overall_score: number;
  verdict: string;
  rubric_scores: RubricScores;
  critiques: CritiqueItem[];
  prep_tasks: PrepTask[];
  grader_provider?: string;
}

export interface DashboardResponse {
  user_id: string;
  profile: {
    id: string;
    full_name: string;
    target_role: string;
  };
  storage_mode: string;
  kpis: {
    readiness_score: number;
    score_delta: number;
    completed_sessions: number;
    peak_difficulty: number;
    top_recurring_gap: string;
    last_active: string;
  };
  score_progression: Array<{
    session_id: string;
    date: string;
    score: number;
    role: string;
  }>;
  recent_sessions: Array<{
    id: string;
    date: string;
    target_role: string;
    round_type: string;
    ats_score: number;
    peak_difficulty: number;
    overall_score: number;
    verdict: string;
  }>;
  skill_readiness: MemoryItem[];
  prep_tasks: PrepTask[];
}

export interface DemoPreset {
  id: string;
  name: string;
  initials: string;
  role_tag: string;
  resume_file: string;
  resume_text: string;
  jd_text: string;
}
