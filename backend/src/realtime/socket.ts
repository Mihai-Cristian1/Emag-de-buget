import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { PRICING } from '../config/pricing';
import type { AppContext } from '../context';
import { OrderScheduler } from '../services/orderScheduler';
import { PricingScheduler } from '../services/pricingScheduler';
import type { AuthenticatedUser } from '../types/domain';
import type { ListingPrice } from '../types/pricing';

export interface RealtimeServerOptions {
  priceRefreshMs?: number;
  orderPollMs?: number;
}

export interface RealtimeServer {
  io: Server;
  scheduler: PricingScheduler;
  orderScheduler: OrderScheduler;
}

interface SocketSessionData {
  user?: AuthenticatedUser;
}

export function createRealtimeServer(
  httpServer: HttpServer,
  context: AppContext,
  options: RealtimeServerOptions = {},
): RealtimeServer {
  const io = new Server(httpServer, {
    cors: {
      origin: context.config.frontendOrigin,
      methods: ['GET', 'POST'],
    },
  });

  const scheduler = new PricingScheduler({
    refreshMs: options.priceRefreshMs ?? PRICING.PRICE_REFRESH_MS,
    rollAllForUser: (userId) => context.pricingService.rollAllForUser(userId),
    onPrices: (userId: number, prices: ListingPrice[]) => {
      for (const item of prices) {
        io.to(`user:${userId}`).emit('price:updated', {
          listingId: item.listingId,
          price: item.price,
        });
      }
    },
    onError: (error) => console.error('[realtime] price refresh failed', error),
  });

  const orderScheduler = new OrderScheduler({
    deliverDueOrders: (at) => context.orderService.deliverDueOrders(at),
    pollMs: options.orderPollMs ?? 1_000,
    onError: (error) => console.error('[realtime] order delivery sweep failed', error),
  });

  context.realtimeBus.onOrderUpdated((payload) => {
    const event = {
      orderId: payload.orderId,
      status: payload.status,
      deliversAt: payload.deliversAt,
      deliveredAt: payload.deliveredAt,
    };
    io.to(`user:${payload.userId}`).emit('order:updated', event);
    for (const shopId of payload.shopIds) {
      io.to(`vendor:${shopId}`).emit('order:updated', event);
    }
  });

  context.realtimeBus.onStockUpdated((payload) => {
    io.to('catalog').emit('stock:updated', {
      listingId: payload.listingId,
      stock: payload.stock,
    });
  });

  context.realtimeBus.onListingUpdated((payload) => {
    io.to('catalog').emit('listing:updated', {
      listingId: payload.listingId,
      ...(payload.deleted ? { deleted: true } : {}),
    });
  });

  context.realtimeBus.onShopUpdated((payload) => {
    io.to('catalog').emit('shop:updated', {
      shopId: payload.shopId,
      ...(payload.deleted ? { deleted: true } : {}),
    });
  });

  context.realtimeBus.onUserUpdated((payload) => {
    const event = {
      userId: payload.userId,
      ...(payload.deleted ? { deleted: true } : {}),
      ...(payload.approvalStatus ? { approvalStatus: payload.approvalStatus } : {}),
      ...(payload.isActive !== undefined ? { isActive: payload.isActive } : {}),
      ...(payload.role ? { role: payload.role } : {}),
    };
    io.to(`user:${payload.userId}`).emit('user:updated', event);
    io.to('admin').emit('user:updated', event);
  });

  io.use((socket, next) => {
    const auth = socket.handshake.auth as { token?: unknown } | undefined;
    const token = typeof auth?.token === 'string' ? auth.token : undefined;
    if (!token) {
      next(new Error('UNAUTHORIZED'));
      return;
    }
    try {
      const user = context.authService.authenticateToken(token);
      (socket.data as SocketSessionData).user = user;
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    const user = (socket.data as SocketSessionData).user;
    if (!user) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${user.id}`);
    socket.join('catalog');
    if (user.role === 'ADMIN') {
      socket.join('admin');
    }
    if (user.role === 'VENDOR' && user.approvalStatus === 'APPROVED') {
      const shop = context.shopService.getVendorShop(user.id);
      if (shop) {
        socket.join(`vendor:${shop.id}`);
      }
    }

    scheduler.addConnection(user.id);
    socket.on('disconnect', () => {
      scheduler.removeConnection(user.id);
    });
  });

  return { io, scheduler, orderScheduler };
}
