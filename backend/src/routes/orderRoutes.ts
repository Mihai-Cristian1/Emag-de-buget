import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth } from '../middlewares/auth';
import { parsePositiveId, requireUser } from '../utils/request';

export function createOrderRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService));

  router.post('/checkout', async (req, res) => {
    const user = requireUser(req);
    const order = await context.orderService.checkout(user.id);
    res.status(201).json({ order });
  });

  router.get('/', (req, res) => {
    const user = requireUser(req);
    res.json({ orders: context.orderService.listUserOrders(user.id) });
  });

  router.get('/:id', (req, res) => {
    const user = requireUser(req);
    const orderId = parsePositiveId(req.params['id'] ?? '', 'order id');
    res.json({ order: context.orderService.getUserOrder(user.id, orderId) });
  });

  return router;
}
