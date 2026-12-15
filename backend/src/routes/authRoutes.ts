import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth } from '../middlewares/auth';
import { AppError } from '../middlewares/errorHandler';

export function createAuthRouter(context: AppContext): Router {
  const router = Router();
  const requireAuth = createRequireAuth(context.authService);

  router.post('/register', async (req, res) => {
    const result = await context.authService.register(req.body);
    res.status(201).json(result);
  });

  router.post('/login', (req, res) => {
    const result = context.authService.login(req.body);
    res.json(result);
  });

  router.get('/me', requireAuth, (req, res) => {
    if (!req.user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication required.');
    }
    res.json(context.authService.me(req.user.id));
  });

  return router;
}
