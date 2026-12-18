import type { ProjectInput, ProjectInputKey } from '@/types';

export interface FieldConfig {
  key: ProjectInputKey;
  label: string;
  hint: string;
  placeholder: string;
  multiline: boolean;
  rows?: number;
  required: boolean;
  min: number;
  max: number;
  /** Render at full width on the two-column form grid. */
  wide?: boolean;
}

export const FIELDS: FieldConfig[] = [
  {
    key: 'name', label: 'Project Name', hint: 'A short, recognisable name.',
    placeholder: 'e.g. CampusCart', multiline: false, required: true, min: 3, max: 80, wide: true,
  },
  {
    key: 'problemStatement', label: 'Problem Statement', hint: 'What problem exists, and for whom?',
    placeholder: 'Describe the problem in concrete terms…', multiline: true, rows: 4, required: true, min: 30, max: 1500, wide: true,
  },
  {
    key: 'proposedSolution', label: 'Proposed Solution', hint: 'How does your idea solve it?',
    placeholder: 'Explain how it works and what makes it different…', multiline: true, rows: 4, required: true, min: 30, max: 1500, wide: true,
  },
  {
    key: 'targetAudience', label: 'Target Audience', hint: 'Who will use or pay for this?',
    placeholder: 'e.g. University students in India aged 18–25', multiline: true, rows: 3, required: true, min: 10, max: 500,
  },
  {
    key: 'techStack', label: 'Technology Stack', hint: 'Languages, frameworks, infrastructure, AI models.',
    placeholder: 'e.g. React, Node.js, PostgreSQL, AWS', multiline: true, rows: 3, required: true, min: 3, max: 400,
  },
  {
    key: 'businessModel', label: 'Business Model', hint: 'How will it make money or sustain itself?',
    placeholder: 'e.g. Freemium with a monthly subscription', multiline: true, rows: 3, required: true, min: 10, max: 800,
  },
  {
    key: 'expectedOutcomes', label: 'Expected Outcomes', hint: 'What does success look like?',
    placeholder: 'e.g. 5,000 active users within 6 months', multiline: true, rows: 3, required: true, min: 10, max: 800,
  },
  {
    key: 'constraints', label: 'Additional Constraints', hint: 'Optional: budget, timeline, regulation, team size.',
    placeholder: 'e.g. Two developers, three-month timeline, limited budget', multiline: true, rows: 3, required: false, min: 0, max: 800, wide: true,
  },
];

export const EMPTY_INPUT: ProjectInput = {
  name: '', problemStatement: '', proposedSolution: '', targetAudience: '',
  techStack: '', businessModel: '', expectedOutcomes: '', constraints: '',
};
