import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { AuthService } from '../services/authService';
import type { Role } from '../types/domain';
import { AppError } from './errorHandler';

export function createRequireAuth(authService: AuthService): RequestHandler {
  return (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith('Bearer ')) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }

    const token = header.slice('Bearer '.length).trim();
    if (!token) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }

    try {
      req.user = authService.authenticateToken(token);
      next();
    } catch (error) {
      next(error);
    }
  };
}

export function requireRole(...roles: Role[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
      return;
    }
    if (!roles.includes(req.user.role)) {
      next(new AppError(403, 'FORBIDDEN', 'You do not have permission to perform this action.'));
      return;
    }
    next();
  };
}

export function requireApprovedVendor(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(new AppError(401, 'UNAUTHORIZED', 'Authentication required.'));
    return;
  }
  if (req.user.role !== 'VENDOR') {
    next(new AppError(403, 'FORBIDDEN', 'Vendor access required.'));
    return;
  }
  if (req.user.approvalStatus !== 'APPROVED') {
    next(new AppError(403, 'VENDOR_NOT_APPROVED', 'Your vendor account is awaiting administrator approval.'));
    return;
  }
  next();
}
