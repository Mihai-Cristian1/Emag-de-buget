import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth, requireRole } from '../middlewares/auth';
import { parsePositiveId, requireUser } from '../utils/request';

export function createAdminRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService), requireRole('ADMIN'));

  router.get('/users', (_req, res) => {
    res.json({ users: context.adminService.listUsers() });
  });

  router.patch('/users/:id', (req, res) => {
    const admin = requireUser(req);
    const userId = parsePositiveId(req.params['id'] ?? '', 'user id');
    res.json({ user: context.adminService.updateUser(admin.id, userId, req.body) });
  });

  router.delete('/users/:id', (req, res) => {
    const admin = requireUser(req);
    const userId = parsePositiveId(req.params['id'] ?? '', 'user id');
    context.adminService.deleteUser(admin.id, userId);
    res.status(204).send();
  });

  router.get('/shops', (_req, res) => {
    res.json({ shops: context.shopService.adminListShops() });
  });

  router.patch('/shops/:id', (req, res) => {
    const shopId = parsePositiveId(req.params['id'] ?? '', 'shop id');
    const shop = context.shopService.adminUpdateShop(shopId, req.body);
    res.json({ shop });
  });

  router.delete('/shops/:id', async (req, res) => {
    const shopId = parsePositiveId(req.params['id'] ?? '', 'shop id');
    await context.shopService.adminDeleteShop(shopId);
    res.status(204).send();
  });

  return router;
}
