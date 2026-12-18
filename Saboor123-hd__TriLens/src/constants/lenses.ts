import type { Lens, LensId } from '@/types';

export const LENSES: Lens[] = [
  {
    id: 'security',
    name: 'Security',
    question: 'How could this be attacked or abused?',
    description:
      'Looks for vulnerabilities, data exposure, abuse cases and trust-boundary mistakes before an attacker does.',
    probes: ['Threat modelling', 'Data privacy', 'Abuse scenarios'],
  },
  {
    id: 'technical',
    name: 'Technical Feasibility',
    question: 'Can this actually be built and scaled?',
    description:
      'Challenges architecture choices, dependencies, complexity and the gap between the plan and what the stack can deliver.',
    probes: ['Architecture', 'Scalability', 'Delivery risk'],
  },
  {
    id: 'market',
    name: 'Market Viability',
    question: 'Will anyone pay for this?',
    description:
      'Tests the audience, the business model and the competitive landscape against the claims made about demand.',
    probes: ['Demand & audience', 'Business model', 'Competition'],
  },
];

export const getLens = (id: LensId): Lens => LENSES.find((l) => l.id === id) ?? LENSES[0];

/** Tailwind classes per lens so styling stays in one place. */
export const LENS_STYLE: Record<LensId, { text: string; border: string; bg: string; glow: string }> = {
  security: {
    text: 'text-alert-400',
    border: 'border-alert-500/30',
    bg: 'bg-alert-500/10',
    glow: 'hover:shadow-glowRed',
  },
  technical: {
    text: 'text-electric-400',
    border: 'border-electric-500/30',
    bg: 'bg-electric-500/10',
    glow: 'hover:shadow-glow',
  },
  market: {
    text: 'text-electric-300',
    border: 'border-electric-300/30',
    bg: 'bg-electric-300/10',
    glow: 'hover:shadow-glow',
  },
};
