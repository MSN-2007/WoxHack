import type { Response } from 'express';
import type { ApiSuccess } from '@shared/types';

/** Every successful response has the shape `{ ok: true, data }`. */
export function send<T>(res: Response, data: T, status = 200): Response<ApiSuccess<T>> {
  return res.status(status).json({ ok: true, data });
}
