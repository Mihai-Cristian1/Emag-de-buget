import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth } from '../middlewares/auth';
import { AppError } from '../middlewares/errorHandler';

export function createEngagementRouter(context: AppContext): Router {
  const router = Router();
  const requireAuth = createRequireAuth(context.authService);

  router.post('/heartbeat', requireAuth, (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    res.json(context.engagementService.heartbeat(req.user.id));
  });

  return router;
}
