import type { TestMode, TestModeId } from '@/types';

export const TEST_MODES: TestMode[] = [
  {
    id: 'startup_validation',
    name: 'Startup Validation',
    tagline: 'Is anyone going to want this?',
    description:
      'Concentrates on market viability: demand, competition, pricing and go-to-market assumptions, with a lighter pass over technical and security basics.',
    lenses: ['market', 'technical'],
    bestFor: 'Early-stage ideas and pitch preparation',
  },
  {
    id: 'technical_stress',
    name: 'Technical Stress Test',
    tagline: 'Will it hold under pressure?',
    description:
      'Concentrates on architecture, scalability, implementation risk and attack surface. Market questions are left to a later pass.',
    lenses: ['technical', 'security'],
    bestFor: 'Systems with a defined stack and design',
  },
  {
    id: 'full_adversarial',
    name: 'Full Adversarial Mode',
    tagline: 'All three lenses, no mercy.',
    description:
      'Security, Technical Feasibility and Market Viability agents all examine the idea and challenge each other before conclusions are drawn.',
    lenses: ['security', 'technical', 'market'],
    bestFor: 'Ideas you are ready to commit to',
  },
];

export const DEFAULT_MODE: TestModeId = 'full_adversarial';

export const getMode = (id: TestModeId): TestMode =>
  TEST_MODES.find((m) => m.id === id) ?? TEST_MODES[2];

export const isModeId = (v: unknown): v is TestModeId =>
  typeof v === 'string' && TEST_MODES.some((m) => m.id === v);
