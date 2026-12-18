export type LensId = 'security' | 'technical' | 'market';

export type TestModeId = 'startup_validation' | 'technical_stress' | 'full_adversarial';

/** The eight fields collected by the submission form. */
export interface ProjectInput {
  name: string;
  problemStatement: string;
  proposedSolution: string;
  targetAudience: string;
  techStack: string;
  businessModel: string;
  expectedOutcomes: string;
  constraints: string;
}

export type ProjectInputKey = keyof ProjectInput;
export type FieldErrors = Partial<Record<ProjectInputKey, string>>;

/**
 * Session lifecycle. Hour 1 only ever produces `awaiting_analysis`;
 * later milestones will move sessions through the remaining states.
 */
export type SessionStatus = 'awaiting_analysis' | 'running' | 'completed' | 'failed';

export interface TestSession {
  id: string;
  status: SessionStatus;
  mode: TestModeId;
  createdAt: string;
}

export interface Project {
  id: string;
  input: ProjectInput;
  session: TestSession;
  createdAt: string;
  updatedAt: string;
}

export interface TestMode {
  id: TestModeId;
  name: string;
  tagline: string;
  description: string;
  lenses: LensId[];
  bestFor: string;
}

export interface Lens {
  id: LensId;
  name: string;
  question: string;
  description: string;
  probes: string[];
}
