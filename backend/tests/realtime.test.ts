import http from 'node:http';
import request from 'supertest';
import { io as createClient, type Socket } from 'socket.io-client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import { createRealtimeServer, type RealtimeServer } from '../src/realtime/socket';
import { createTestContext, type TestContext } from './helpers';

interface PriceUpdatedEvent {
  listingId: number;
  price: {
    finalPriceCents: number;
    marginRate: number;
    luckFactor: number;
    pityCount: number;
    rolledAt: string;
  };
}

function waitForEvent<T>(
  socket: Socket,
  event: string,
  timeoutMs = 1500,
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error(`Timed out waiting for socket event ${event}`));
    }, timeoutMs);
    socket.once(event, (payload: T) => {
      clearTimeout(timeout);
      resolve(payload);
    });
  });
}

function waitForConnectError(socket: Socket, timeoutMs = 1500): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error('Timed out waiting for connect_error'));
    }, timeoutMs);
    socket.once('connect_error', (error: Error) => {
      clearTimeout(timeout);
      resolve(error.message);
    });
  });
}

describe('Socket.IO realtime pricing', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;
  let httpServer: http.Server;
  let realtime: RealtimeServer;
  let baseUrl: string;
  const openSockets: Socket[] = [];

  beforeEach(async () => {
    testContext = createTestContext();
    app = createApp(testContext.context);
    httpServer = http.createServer(app);
    realtime = createRealtimeServer(httpServer, testContext.context, {
      priceRefreshMs: 30,
    });
    await new Promise<void>((resolve) => {
      httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const address = httpServer.address();
    if (!address || typeof address === 'string') {
      throw new Error('Test server did not expose a port.');
    }
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    for (const socket of openSockets.splice(0)) {
      socket.close();
    }
    realtime.scheduler.stopAll();
    realtime.io.close();
    await new Promise<void>((resolve) => {
      httpServer.close(() => resolve());
    });
    testContext.cleanup();
  });

  async function createListingAndCustomer(): Promise<{
    token: string;
    listingId: number;
    shopId: number;
    vendorToken: string;
    vendorUserId: number;
  }> {
    const register = async (
      username: string,
      email: string,
      role: 'CUSTOMER' | 'VENDOR',
    ) => {
      const response = await request(app).post('/api/auth/register').send({
        username,
        email,
        password: 'Password123!',
        role,
      });
      expect(response.status).toBe(201);
      return {
        token: response.body.token as string,
        userId: response.body.user.id as number,
      };
    };

    const customer = await register('socket_customer', 'socketc@example.com', 'CUSTOMER');
    const vendor = await register('socket_vendor', 'socketv@example.com', 'VENDOR');
    testContext.context.db
      .prepare(`UPDATE users SET approval_status = 'APPROVED' WHERE id = ?`)
      .run(vendor.userId);

    const shop = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: 'Socket Shop' });
    expect(shop.status).toBe(201);
    const listing = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        title: 'Socket Game',
        platform: 'STEAM',
        description: '',
        basePriceCents: 4000,
        stock: 5,
      });
    expect(listing.status).toBe(201);

    return {
      token: customer.token,
      listingId: listing.body.listing.id as number,
      shopId: shop.body.shop.id as number,
      vendorToken: vendor.token,
      vendorUserId: vendor.userId,
    };
  }

  it('rejects missing and invalid socket auth tokens', async () => {
    const missing = createClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
    });
    openSockets.push(missing);
    expect(await waitForConnectError(missing)).toBe('UNAUTHORIZED');

    const invalid = createClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      auth: { token: 'bad-token' },
    });
    openSockets.push(invalid);
    expect(await waitForConnectError(invalid)).toBe('UNAUTHORIZED');
  });

  async function connectSocket(token: string): Promise<Socket> {
    const socket = createClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
      forceNew: true,
      auth: { token },
    });
    openSockets.push(socket);
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket did not connect')), 1500);
      socket.once('connect', () => {
        clearTimeout(timeout);
        resolve();
      });
      socket.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
    // Allow the server connection handler to finish joining its rooms.
    await new Promise((resolve) => setTimeout(resolve, 20));
    return socket;
  }

  it('authenticates sockets and emits price:updated on each refresh tick', async () => {
    const setup = await createListingAndCustomer();
    const socket = await connectSocket(setup.token);

    const event = await waitForEvent<PriceUpdatedEvent>(socket, 'price:updated');
    expect(event.listingId).toBe(setup.listingId);
    expect(event.price.marginRate).toBeGreaterThanOrEqual(-0.2);
    expect(event.price.marginRate).toBeLessThanOrEqual(0.5);
    expect(event.price.finalPriceCents).toBeGreaterThan(0);
    expect(event.price.luckFactor).toBeGreaterThanOrEqual(0);
    expect(Number.isNaN(Date.parse(event.price.rolledAt))).toBe(false);

    socket.close();
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(realtime.scheduler.activeUserCount()).toBe(0);
  });

  it('forwards stock and order updates to authenticated sockets', async () => {
    const setup = await createListingAndCustomer();
    const socket = await connectSocket(setup.token);

    const stockEventPromise = waitForEvent<{ listingId: number; stock: number }>(
      socket,
      'stock:updated',
    );
    const added = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${setup.token}`)
      .send({ listingId: setup.listingId, quantity: 1 });
    expect(added.status).toBe(201);

    const orderEventPromise = waitForEvent<{
      orderId: number;
      status: string;
      deliversAt: string;
      deliveredAt: string | null;
    }>(socket, 'order:updated');
    const checkout = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${setup.token}`);
    expect(checkout.status).toBe(201);
    await expect(stockEventPromise).resolves.toEqual({
      listingId: setup.listingId,
      stock: 4,
    });

    const order = checkout.body.order as { id: number; deliversAt: string };
    const future = new Date(Date.parse(order.deliversAt) + 1000);
    testContext.context.orderService.deliverDueOrders(future);

    await expect(orderEventPromise).resolves.toEqual({
      orderId: order.id,
      status: 'DELIVERED',
      deliversAt: order.deliversAt,
      deliveredAt: future.toISOString(),
    });
  });

  it('broadcasts catalog and user updates from vendor and admin edits', async () => {
    const setup = await createListingAndCustomer();
    const customerSocket = await connectSocket(setup.token);

    seedAdmin(testContext.context.db, {
      username: 'realtime_admin',
      email: 'realtime_admin@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'realtime_admin', password: 'AdminPass123!' });
    const adminSocket = await connectSocket(adminLogin.body.token as string);

    const listingPromise = waitForEvent<{ listingId: number }>(
      customerSocket,
      'listing:updated',
    );
    const updatedListing = await request(app)
      .patch(`/api/vendor/listings/${setup.listingId}`)
      .set('Authorization', `Bearer ${setup.vendorToken}`)
      .send({ stock: 7 });
    expect(updatedListing.status).toBe(200);
    await expect(listingPromise).resolves.toEqual({ listingId: setup.listingId });

    const shopPromise = waitForEvent<{ shopId: number }>(customerSocket, 'shop:updated');
    const updatedShop = await request(app)
      .patch('/api/vendor/shop')
      .set('Authorization', `Bearer ${setup.vendorToken}`)
      .send({ description: 'Updated socket shop' });
    expect(updatedShop.status).toBe(200);
    await expect(shopPromise).resolves.toEqual({ shopId: setup.shopId });

    const userPromise = waitForEvent<{ userId: number; approvalStatus: string }>(
      adminSocket,
      'user:updated',
    );
    const updatedUser = await request(app)
      .patch(`/api/admin/users/${setup.vendorUserId}`)
      .set('Authorization', `Bearer ${adminLogin.body.token}`)
      .send({ approvalStatus: 'PENDING' });
    expect(updatedUser.status).toBe(200);
    await expect(userPromise).resolves.toMatchObject({
      userId: setup.vendorUserId,
      approvalStatus: 'PENDING',
    });
  });
});
