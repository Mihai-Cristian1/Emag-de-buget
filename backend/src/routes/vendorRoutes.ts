import { Router } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth, requireApprovedVendor } from '../middlewares/auth';
import { createImageUpload } from '../middlewares/upload';
import { parsePositiveId, requireUser } from '../utils/request';

export function createVendorRouter(context: AppContext): Router {
  const router = Router();
  router.use(createRequireAuth(context.authService), requireApprovedVendor);

  const uploadImage = createImageUpload(context.config.maxUploadBytes);

  router.get('/shop', (req, res) => {
    const user = requireUser(req);
    res.json({ shop: context.shopService.getVendorShop(user.id) });
  });

  router.post('/shop', (req, res) => {
    const user = requireUser(req);
    const shop = context.shopService.createVendorShop(user.id, req.body);
    res.status(201).json({ shop });
  });

  router.patch('/shop', (req, res) => {
    const user = requireUser(req);
    const shop = context.shopService.updateVendorShop(user.id, req.body);
    res.json({ shop });
  });

  router.post('/shop/logo', uploadImage, async (req, res) => {
    const user = requireUser(req);
    const shop = await context.shopService.uploadVendorLogo(user.id, req.file);
    res.json({ shop });
  });

  router.get('/listings', (req, res) => {
    const user = requireUser(req);
    res.json({ listings: context.listingService.listVendorListings(user.id) });
  });

  router.post('/listings', (req, res) => {
    const user = requireUser(req);
    const listing = context.listingService.createVendorListing(user.id, req.body);
    res.status(201).json({ listing });
  });

  router.patch('/listings/:id', (req, res) => {
    const user = requireUser(req);
    const listingId = parsePositiveId(req.params['id'] ?? '', 'listing id');
    const listing = context.listingService.updateVendorListing(user.id, listingId, req.body);
    res.json({ listing });
  });

  router.delete('/listings/:id', async (req, res) => {
    const user = requireUser(req);
    const listingId = parsePositiveId(req.params['id'] ?? '', 'listing id');
    await context.listingService.deleteVendorListing(user.id, listingId);
    res.status(204).send();
  });

  router.post('/listings/:id/cover', uploadImage, async (req, res) => {
    const user = requireUser(req);
    const listingId = parsePositiveId(req.params['id'] ?? '', 'listing id');
    const listing = await context.listingService.uploadVendorCover(
      user.id,
      listingId,
      req.file,
    );
    res.json({ listing });
  });

  router.get('/orders', (req, res) => {
    const user = requireUser(req);
    res.json({ orders: context.orderService.listVendorOrders(user.id) });
  });

  return router;
}
