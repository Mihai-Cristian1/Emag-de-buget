import { Router, type Request } from 'express';
import type { AppContext } from '../context';
import { createRequireAuth } from '../middlewares/auth';
import { parsePositiveId } from '../utils/request';
import {
  catalogQuerySchema,
  type CatalogFilters,
} from '../validation/catalog';
import { parseInput } from '../validation/parse';

function parseCatalogFilters(query: Request['query']): CatalogFilters {
  const raw: Record<string, string | undefined> = {};
  for (const key of ['search', 'platform', 'shopId']) {
    const value = query[key];
    if (typeof value === 'string' && value.trim() !== '') {
      raw[key] = value;
    }
  }
  return parseInput(catalogQuerySchema, raw, 'Invalid catalog filters.');
}

export function createCatalogRouter(context: AppContext): Router {
  const router = Router();
  const requireAuth = createRequireAuth(context.authService);

  router.get('/shops', requireAuth, (_req, res) => {
    res.json({ shops: context.shopService.listActiveShops() });
  });

  router.get('/shops/:id', requireAuth, (req, res) => {
    const shopId = parsePositiveId(req.params['id'] ?? '', 'shop id');
    res.json(context.shopService.getActiveShopWithListings(shopId));
  });

  router.get('/listings', requireAuth, (req, res) => {
    const filters = parseCatalogFilters(req.query);
    res.json({ listings: context.listingService.listCatalog(filters) });
  });

  router.get('/listings/:id', requireAuth, (req, res) => {
    const listingId = parsePositiveId(req.params['id'] ?? '', 'listing id');
    res.json({ listing: context.listingService.getCatalogListing(listingId) });
  });

  return router;
}
