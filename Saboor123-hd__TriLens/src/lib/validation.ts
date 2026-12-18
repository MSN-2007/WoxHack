import { FIELDS } from '@/constants/fields';
import type { FieldErrors, ProjectInput, ProjectInputKey } from '@/types';

export function validateField(key: ProjectInputKey, rawValue: string): string | undefined {
  const cfg = FIELDS.find((f) => f.key === key);
  if (!cfg) return undefined;
  const value = rawValue.trim();
  if (!value) return cfg.required ? `${cfg.label} is required.` : undefined;
  if (value.length < cfg.min) return `${cfg.label} needs at least ${cfg.min} characters (currently ${value.length}).`;
  if (value.length > cfg.max) return `${cfg.label} must be ${cfg.max} characters or fewer (currently ${value.length}).`;
  return undefined;
}

export function validateInput(input: ProjectInput): FieldErrors {
  const errors: FieldErrors = {};
  for (const f of FIELDS) {
    const msg = validateField(f.key, input[f.key]);
    if (msg) errors[f.key] = msg;
  }
  return errors;
}

export const hasErrors = (errors: FieldErrors): boolean => Object.keys(errors).length > 0;

/** Trim every field before persisting so stored data is clean. */
export function normalizeInput(input: ProjectInput): ProjectInput {
  const out = { ...input };
  (Object.keys(out) as ProjectInputKey[]).forEach((k) => { out[k] = out[k].trim(); });
  return out;
}
