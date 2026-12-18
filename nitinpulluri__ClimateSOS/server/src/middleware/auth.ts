import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import type { Role } from '@shared/types';
import { AppError } from '../utils/errors';
import { prisma } from '../prisma/client';

export interface AuthUser {
  id: string;
  role: Role;
  name: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    user?: AuthUser;
  }
}

interface TokenPayload {
  sub: string;
  role: Role;
  name: string;
}

export function signToken(user: AuthUser): string {
  const payload: TokenPayload = { sub: user.id, role: user.role, name: user.name };
  return jwt.sign(payload, env.JWT_SECRET, { expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'] });
}

export function verifyToken(token: string): AuthUser | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET) as TokenPayload;
    return { id: decoded.sub, role: decoded.role, name: decoded.name };
  } catch {
    return null;
  }
}

/** Requires a valid `Authorization: Bearer <jwt>` header. */
export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith('Bearer ') ? header.slice(7) : null;
  const user = token ? verifyToken(token) : null;
  if (!user) return next(AppError.unauthorized());
  // The account may be gone (e.g. the demo data was reset): ask them to sign in again
  // instead of failing later with a database error.
  prisma.user
    .findUnique({ where: { id: user.id }, select: { id: true } })
    .then((found) => {
      if (!found) return next(AppError.unauthorized());
      req.user = user;
      next();
    })
    .catch(next);
}

/** Role guard; use after requireAuth. */
export function requireRole(...roles: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(AppError.unauthorized());
    if (!roles.includes(req.user.role)) return next(AppError.forbidden());
    next();
  };
}

/** Narrowing helper for controllers behind requireAuth. */
export function currentUser(req: Request): AuthUser {
  if (!req.user) throw AppError.unauthorized();
  return req.user;
}
