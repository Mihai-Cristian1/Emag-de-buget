import cors from 'cors';
import express, { type Express } from 'express';
import type { AppContext } from './context';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler';
import { createAuthRouter } from './routes/authRoutes';
import { createEngagementRouter } from './routes/engagementRoutes';
import { createCatalogRouter } from './routes/catalogRoutes';
import { createVendorRouter } from './routes/vendorRoutes';
import { createAdminRouter } from './routes/adminRoutes';
import { createCartRouter } from './routes/cartRoutes';
import { createOrderRouter } from './routes/orderRoutes';
import { createDevRouter } from './routes/devRoutes';

export function createApp(context: AppContext): Express {
  const app = express();
  app.disable('x-powered-by');

  app.use(cors({ origin: context.config.frontendOrigin }));
  app.use(express.json({ limit: '1mb' }));
  app.use(
    '/uploads',
    express.static(context.config.uploadDir, {
      index: false,
      fallthrough: true,
    }),
  );

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', createAuthRouter(context));
  app.use('/api/engagement', createEngagementRouter(context));
  app.use('/api/vendor', createVendorRouter(context));
  app.use('/api/admin', createAdminRouter(context));
  app.use('/api/cart', createCartRouter(context));
  app.use('/api/orders', createOrderRouter(context));
  app.use('/api/dev', createDevRouter(context));
  app.use('/api', createCatalogRouter(context));

  app.use('/api', notFoundHandler);
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
