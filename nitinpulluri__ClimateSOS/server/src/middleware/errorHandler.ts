import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { Prisma } from '@prisma/client';
import type { ApiFailure } from '@shared/types';
import { AppError } from '../utils/errors';
import { logger } from '../utils/logger';

export function notFoundHandler(req: Request, _res: Response, next: NextFunction) {
  next(new AppError(404, 'NOT_FOUND', `No API route for ${req.method} ${req.path}`));
}

/** Central error handler: users get friendly messages; details go to the logs. */
export function errorHandler(err: unknown, req: Request, res: Response<ApiFailure>, _next: NextFunction) {
  if (err instanceof ZodError) {
    const fields = err.flatten().fieldErrors;
    return res.status(400).json({
      ok: false,
      error: { code: 'VALIDATION_ERROR', message: 'Some details need fixing.', details: fields },
    });
  }
  if (err instanceof AppError) {
    return res
      .status(err.status)
      .json({ ok: false, error: { code: err.code, message: err.message, details: err.details } });
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      return res.status(409).json({ ok: false, error: { code: 'CONFLICT', message: 'That already exists.' } });
    }
    if (err.code === 'P2025') {
      return res.status(404).json({ ok: false, error: { code: 'NOT_FOUND', message: 'Item not found.' } });
    }
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ ok: false, error: { code: 'BAD_JSON', message: 'Request body is not valid JSON.' } });
  }
  logger.error({ err, path: req.path, method: req.method }, 'Unhandled error');
  return res.status(500).json({
    ok: false,
    error: { code: 'INTERNAL', message: 'Something went wrong on our side. Please try again.' },
  });
}
