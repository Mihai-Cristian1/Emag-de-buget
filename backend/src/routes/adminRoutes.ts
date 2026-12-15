import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth, requireRole } from '../middlewares/auth';
import { parsePositiveId } from '../utils/request';

export function createAdminRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService), requireRole('ADMIN'));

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
