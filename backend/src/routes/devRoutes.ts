import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth, requireRole } from '../middlewares/auth';
import { AppError } from '../middlewares/errorHandler';
import { parsePositiveId } from '../utils/request';

export function createDevRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService), requireRole('ADMIN'));
  router.use((_req, _res, next) => {
    if (!context.config.enableDevMailbox) {
      next(new AppError(404, 'NOT_FOUND', 'The dev mailbox is disabled.'));
      return;
    }
    next();
  });

  router.get('/mailbox', (_req, res) => {
    res.json({ emails: context.mail.list() });
  });

  router.get('/mailbox/:id', (req, res) => {
    const emailId = parsePositiveId(req.params['id'] ?? '', 'email id');
    const email = context.mail.get(emailId);
    if (!email) {
      throw new AppError(404, 'EMAIL_NOT_FOUND', 'Email not found.');
    }
    res.json({ email });
  });

  return router;
}
