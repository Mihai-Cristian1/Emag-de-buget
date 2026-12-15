import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth } from '../middlewares/auth';
import { parsePositiveId, requireUser } from '../utils/request';

export function createCartRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService));

  router.get('/', (req, res) => {
    const user = requireUser(req);
    res.json({ cart: context.cartService.getCart(user.id) });
  });

  router.post('/items', (req, res) => {
    const user = requireUser(req);
    const cart = context.cartService.addItem(user.id, req.body);
    res.status(201).json({ cart });
  });

  router.patch('/items/:id', (req, res) => {
    const user = requireUser(req);
    const itemId = parsePositiveId(req.params['id'] ?? '', 'cart item id');
    const cart = context.cartService.updateQuantity(user.id, itemId, req.body);
    res.json({ cart });
  });

  router.delete('/items/:id', (req, res) => {
    const user = requireUser(req);
    const itemId = parsePositiveId(req.params['id'] ?? '', 'cart item id');
    const cart = context.cartService.removeItem(user.id, itemId);
    res.json({ cart });
  });

  router.post('/items/:id/refresh', (req, res) => {
    const user = requireUser(req);
    const itemId = parsePositiveId(req.params['id'] ?? '', 'cart item id');
    const cart = context.cartService.refreshItem(user.id, itemId);
    res.json({ cart });
  });

  return router;
}
