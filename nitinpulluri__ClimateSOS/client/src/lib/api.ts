import type { ApiResponse } from '@shared/types';
import { useAuth } from '@/store/auth';

/** An API error with a message that is safe and friendly to show to people. */
export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
  /** Field-level validation messages from the server, if any. */
  get fieldErrors(): Record<string, string[]> {
    return (this.details && typeof this.details === 'object' ? this.details : {}) as Record<string, string[]>;
  }
}

const OFFLINE_MESSAGE = 'We could not reach ClimateSOS. Check your connection and try again.';

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = useAuth.getState().token;
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(OFFLINE_MESSAGE, 0, 'NETWORK');
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await res.json()) as ApiResponse<T>;
  } catch {
    // fall through to the generic error below
  }

  if (res.status === 401 && token) {
    useAuth.getState().logout();
  }
  if (!json) throw new ApiError('Something went wrong. Please try again.', res.status, 'BAD_RESPONSE');
  if (!json.ok) throw new ApiError(json.error.message, res.status, json.error.code, json.error.details);
  return json.data;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  return 'Something went wrong. Please try again.';
}

/** Build a query string, skipping empty values. */
export function qs(params: Record<string, string | number | boolean | undefined | null>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : '';
}
