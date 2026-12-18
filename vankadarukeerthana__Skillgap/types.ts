export type SkillAbr =
  | 'IT'
  | 'ENG'
  | 'ANLS'
  | 'RSCH'
  | 'QA'
  | 'PRJM'
  | 'FIN'
  | 'ACCT'
  | 'SALE'
  | 'MRKT'
  | 'MGMT'
  | 'DSGN'
  | 'HCPR'
  | 'ADM'
  | 'LGL'
  | 'HR'
  | 'CUST'
  | 'BD'
  | string;

export interface RawJobPostingRow {
  job_id: string;
  company_id?: string;
  title?: string;
  description?: string;
  max_salary?: string;
  med_salary?: string;
  min_salary?: string;
  pay_period?: string;
  formatted_work_type?: string;
  location?: string;
  applies?: string;
  original_listed_time?: string;
  remote_allowed?: string;
  views?: string;
  job_posting_url?: string;
  application_url?: string;
  application_type?: string;
  expiry?: string;
  closed_time?: string;
  formatted_experience_level?: string;
  skills_desc?: string;
  listed_time?: string;
  posting_domain?: string;
  sponsored?: string;
  work_type?: string;
  currency?: string;
  compensation_type?: string;
}

export interface RawJobSkillRow {
  job_id: string;
  skill_abr: string;
}

export interface MergedJobPosting {
  job_id: string;
  company_id: string;
  title: string;
  description: string;
  location: string;
  formatted_work_type: string;
  formatted_experience_level: string;
  remote_allowed: boolean;
  salarySummary: string;
  applies: number | null;
  views: number | null;
  skills_desc: string;
  skill_abrs: string[];
  skillLabels: string[];
  extractedTools: string[];
  extractedConstraints: string[];
}

export interface SkillFrequencyItem {
  keyword: string;
  category: 'tool' | 'constraint' | 'domain';
  mentionCount: number;
  jobPercentage: number;
  sampleJobTitles: string[];
  sampleSnippet: string;
  inSyllabus: boolean;
}

export interface GapAnalysisResult {
  matchingJobCount: number;
  totalJobCount: number;
  readinessScore: number;
  coveredCount: number;
  totalTargetSignals: number;
  coveredTopics: SkillFrequencyItem[];
  missingSkills: SkillFrequencyItem[];
  lagAlerts: SkillFrequencyItem[];
  domainBreakdown: { abr: string; label: string; count: number }[];
}

export interface AntiToyProjectCard {
  id: string;
  targetSkill: string;
  title: string;
  difficulty: string;
  estimatedHours: string;
  whatItReplaces: string;
  realWorldChallenge: string;
  whatGoesWrong: string;
  deliverable: string;
  suggestedDataset: string;
  resumeBullet: string;
}

export interface ChecklistTask {
  id: string;
  week: 1 | 2 | 3 | 4;
  weekTitle: string;
  label: string;
  detail: string;
  skillTag: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: number;
  error?: boolean;
}
