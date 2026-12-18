import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import * as z from 'zod/v4';
import { logger } from '../utils/logger';

/**
 * Turns a person's own words ("my mother can't walk and uses oxygen at night")
 * into the structured needs the priority engine scores. Claude reads it when
 * credentials are configured; otherwise a keyword matcher fills in, so the
 * feature never breaks a demo.
 */
const NeedsSchema = z.object({
  mobility: z.enum(['INDEPENDENT', 'NEEDS_ASSISTANCE', 'WHEELCHAIR', 'BEDRIDDEN']),
  medicalDependencies: z.array(z.enum(['OXYGEN', 'DIALYSIS', 'INSULIN', 'OTHER'])),
  visualImpairment: z.boolean(),
  hearingImpairment: z.boolean(),
  cognitiveImpairment: z.boolean(),
  pregnant: z.boolean(),
  pregnancyTrimester: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  livesAlone: z.boolean(),
  childrenUnder5Count: z.number().int(),
  summary: z.string().describe('One or two plain-English sentences a rescue volunteer should know, e.g. "Bedridden, on oxygen at night; needs a stretcher and a car."'),
  findings: z.array(z.string()).describe('Each need found, quoting or paraphrasing the words it came from, e.g. "Wheelchair — \'can\'t walk since the stroke\'"'),
});
export type NeedsResult = z.infer<typeof NeedsSchema> & { source: 'ai' | 'keywords' };

const SYSTEM = `You help register vulnerable people for flood and cyclone evacuation in Hyderabad, India.
Read what the person wrote about their difficulties (English, Telugu, Hindi or a mix) and fill in their needs.
Only mark a need the text supports; leave the rest at the safe default (INDEPENDENT, false, empty, 0, null).
Mobility: BEDRIDDEN if they cannot get out of bed, WHEELCHAIR if they use one, NEEDS_ASSISTANCE if they walk only with help, a walker or a stick.
Medical: OXYGEN, DIALYSIS, INSULIN, or OTHER for any other treatment they cannot miss.
Write the summary for a volunteer who has to plan the rescue: what to bring and how to move the person.`;

let client: Anthropic | null = null;

export async function understandNeeds(text: string): Promise<NeedsResult> {
  try {
    client ??= new Anthropic();
    const res = await client.beta.messages.parse({
      model: 'claude-opus-5-5',
      max_tokens: 4000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'low', format: betaZodOutputFormat(NeedsSchema) },
      system: SYSTEM,
      messages: [{ role: 'user', content: text }],
    });
    if (res.stop_reason === 'refusal' || !res.parsed_output) throw new Error(`no parsed output (${res.stop_reason})`);
    return { ...res.parsed_output, source: 'ai' };
  } catch (err) {
    logger.warn({ err: err instanceof Error ? err.message : err }, 'AI needs reader unavailable; using keyword matcher');
    return keywordNeeds(text);
  }
}

/** Offline fallback: simple keyword rules in English, Hindi and Telugu (romanised). */
export function keywordNeeds(text: string): NeedsResult {
  const s = ` ${text.toLowerCase()} `;
  const has = (...words: string[]) => words.find((w) => s.includes(w));
  const findings: string[] = [];
  const note = (label: string, word?: string) => word && findings.push(`${label} — "${word.trim()}"`);

  let mobility: NeedsResult['mobility'] = 'INDEPENDENT';
  const bed = has('bedridden', 'bed ridden', 'bed-ridden', "can't get out of bed", 'cannot get out of bed', 'paralys', 'stretcher');
  const chair = has('wheelchair', 'wheel chair');
  const assist = has("can't walk", 'cannot walk', 'unable to walk', 'walker', 'walking stick', ' stick', 'crutch', 'help walking', 'difficulty walking', 'limp', 'knee', 'stroke', 'fracture');
  if (bed) { mobility = 'BEDRIDDEN'; note('Bedridden', bed); }
  else if (chair) { mobility = 'WHEELCHAIR'; note('Wheelchair', chair); }
  else if (assist) { mobility = 'NEEDS_ASSISTANCE'; note('Needs help walking', assist); }

  const medicalDependencies: NeedsResult['medicalDependencies'] = [];
  const med = (code: NeedsResult['medicalDependencies'][number], label: string, ...w: string[]) => {
    const hit = has(...w);
    if (hit) { medicalDependencies.push(code); note(label, hit); }
  };
  med('OXYGEN', 'On oxygen', 'oxygen', 'concentrator', 'ventilator', 'breathing machine', 'copd');
  med('DIALYSIS', 'Dialysis', 'dialysis', 'kidney');
  med('INSULIN', 'Insulin', 'insulin', 'diabet', 'sugar patient');
  if (!medicalDependencies.length) med('OTHER', 'Other medical need', 'heart', 'cancer', 'chemo', 'seizure', 'epilep', 'medicine', 'tablets', 'bp ', 'blood pressure', 'asthma');

  const flag = (label: string, ...w: string[]) => { const hit = has(...w); note(label, hit); return !!hit; };
  const visualImpairment = flag('Visual impairment', 'blind', "can't see", 'cannot see', 'poor eyesight', 'vision');
  const hearingImpairment = flag('Hearing impairment', 'deaf', "can't hear", 'cannot hear', 'hard of hearing', 'hearing aid');
  const cognitiveImpairment = flag('Cognitive impairment', 'dementia', 'alzheimer', 'memory loss', 'forgets', 'autis', 'mental');
  const pregnant = flag('Pregnant', 'pregnan', 'expecting', 'months along', 'garbh');
  const livesAlone = flag('Lives alone', 'alone', 'by myself', 'by herself', 'by himself', 'no one at home', 'nobody at home', 'akela', 'akeli');

  const month = s.match(/(\d)\s*(?:th|st|nd|rd)?\s*month/);
  const pregnancyTrimester = pregnant ? (has('third trimester', '3rd trimester', 'due soon', 'due next') || (month && +month[1] >= 7) ? 3 : month && +month[1] >= 4 ? 2 : month ? 1 : null) : null;

  const kids = s.match(/(\d+|one|two|three)\s+(?:small |little |young )?(?:kids|children|babies|toddlers)/);
  const words: Record<string, number> = { one: 1, two: 2, three: 3 };
  let childrenUnder5Count = kids ? (words[kids[1]] ?? Math.min(10, Number(kids[1]))) : 0;
  if (!childrenUnder5Count && has('baby', 'infant', 'newborn', 'toddler')) childrenUnder5Count = 1;
  if (childrenUnder5Count) note('Young children', kids?.[0] ?? has('baby', 'infant', 'newborn', 'toddler'));

  return {
    mobility, medicalDependencies, visualImpairment, hearingImpairment, cognitiveImpairment, pregnant, pregnancyTrimester, livesAlone, childrenUnder5Count,
    summary: findings.length ? `Found ${findings.length} need${findings.length > 1 ? 's' : ''}: ${findings.map((f) => f.split(' — ')[0].toLowerCase()).join(', ')}.` : 'No specific needs recognised — please tick them below.',
    findings,
    source: 'keywords',
  };
}
