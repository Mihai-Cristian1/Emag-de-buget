import type { Request } from 'express';
import { AppError } from '../middlewares/errorHandler';
import type { AuthenticatedUser } from '../types/domain';

export function requireUser(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
  }
  return req.user;
}

export function parsePositiveId(raw: string, label = 'id'): number {
  if (!/^\d+$/.test(raw)) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new AppError(400, 'VALIDATION_ERROR', `Invalid ${label}.`);
  }
  return value;
}
