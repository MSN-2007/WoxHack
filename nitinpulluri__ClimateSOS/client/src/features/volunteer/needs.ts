import type { CitizenProfileDTO } from '@shared/types';
import type { VT } from '@/i18n/volunteer';

/** "82 yrs · Wheelchair · On oxygen · Lives alone — bring a vehicle", in the volunteer's language. */
export function needsSummary(p: CitizenProfileDTO, t: VT): string {
  const parts = [t('yrs', { n: p.age })];
  if (p.mobility !== 'INDEPENDENT') parts.push(t.mobility(p.mobility));
  for (const m of p.medicalDependencies) parts.push(t.medical(m));
  if (p.pregnant) parts.push(p.pregnancyTrimester === 3 ? t('pregnant3') : t('pregnant'));
  if (p.childrenUnder5Count) parts.push(t('infants', { n: p.childrenUnder5Count }));
  if (p.visualImpairment) parts.push(t('lowVision'));
  if (p.hearingImpairment) parts.push(t('hearing'));
  if (p.cognitiveImpairment) parts.push(t('memory'));
  if (p.livesAlone) parts.push(t('alone'));
  const s = parts.join(' · ');
  return p.mobility === 'WHEELCHAIR' || p.mobility === 'BEDRIDDEN' ? `${s} — ${t('bringVehicle')}` : s;
}
