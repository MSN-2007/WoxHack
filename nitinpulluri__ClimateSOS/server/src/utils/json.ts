/** Helpers for the JSON-encoded list columns (kept as strings for SQLite/Postgres portability). */
export function parseList<T extends string>(value: string | null | undefined, allowed?: readonly T[]): T[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return [];
    const strings = parsed.filter((v): v is T => typeof v === 'string');
    return allowed ? strings.filter((v) => allowed.includes(v)) : strings;
  } catch {
    return [];
  }
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export const toJson = (value: unknown): string => JSON.stringify(value ?? null);
