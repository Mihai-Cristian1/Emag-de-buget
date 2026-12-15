import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import { OrderScheduler } from '../src/services/orderScheduler';
import { createTestContext, type TestContext } from './helpers';

interface TestListing {
  id: number;
  stock: number;
  shopId: number;
  shopName: string;
  vendorToken: string;
}

describe('Cart, checkout, orders, email, and delivery', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    testContext = createTestContext();
    app = createApp(testContext.context);
  });

  afterEach(() => {
    testContext.cleanup();
  });

  async function register(
    username: string,
    email: string,
    role: 'CUSTOMER' | 'VENDOR',
  ): Promise<{ token: string; userId: number }> {
    const response = await request(app).post('/api/auth/register').send({
      username,
      email,
      password: 'Password123!',
      role,
    });
    expect(response.status).toBe(201);
    return { token: response.body.token as string, userId: response.body.user.id as number };
  }

  async function createVendorShopWithListing(
    suffix: string,
    listingData: {
      title: string;
      basePriceCents: number;
      stock: number;
      platform?: string;
    },
  ): Promise<TestListing> {
    const vendor = await register(`vendor_${suffix}`, `vendor_${suffix}@example.com`, 'VENDOR');
    testContext.context.db
      .prepare(`UPDATE users SET approval_status = 'APPROVED' WHERE id = ?`)
      .run(vendor.userId);

    const shop = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: `Shop ${suffix}`, description: `Shop ${suffix} description` });
    expect(shop.status).toBe(201);

    const listing = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        title: listingData.title,
        platform: listingData.platform ?? 'STEAM',
        description: `${listingData.title} description`,
        basePriceCents: listingData.basePriceCents,
        stock: listingData.stock,
      });
    expect(listing.status).toBe(201);

    return {
      id: listing.body.listing.id as number,
      stock: listing.body.listing.stock as number,
      shopId: shop.body.shop.id as number,
      shopName: shop.body.shop.name as string,
      vendorToken: vendor.token,
    };
  }

  async function addToCart(token: string, listingId: number, quantity: number) {
    return request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${token}`)
      .send({ listingId, quantity });
  }

  async function getCart(token: string) {
    return request(app).get('/api/cart').set('Authorization', `Bearer ${token}`);
  }

  it('adds, updates, removes, and totals cross-shop cart items with 2-hour locks', async () => {
    const customer = await register('cart_customer', 'cartc@example.com', 'CUSTOMER');
    const listingA = await createVendorShopWithListing('a', {
      title: 'Game A',
      basePriceCents: 5000,
      stock: 5,
    });
    const listingB = await createVendorShopWithListing('b', {
      title: 'Game B',
      basePriceCents: 2000,
      stock: 3,
    });

    const empty = await getCart(customer.token);
    expect(empty.status).toBe(200);
    expect(empty.body.cart).toEqual({
      items: [],
      totals: { subtotalCents: 0, taxCents: 0, marginCents: 0, totalCents: 0 },
    });

    const addedA = await addToCart(customer.token, listingA.id, 2);
    expect(addedA.status).toBe(201);
    expect(addedA.body.cart.items).toHaveLength(1);
    const itemA = addedA.body.cart.items[0];
    expect(itemA).toMatchObject({
      listingId: listingA.id,
      quantity: 2,
      expired: false,
      listing: {
        title: 'Game A',
        shopId: listingA.shopId,
        shopName: listingA.shopName,
      },
    });
    expect(itemA.lineTotalCents).toBe(itemA.finalPriceCents * 2);
    expect(Date.parse(itemA.lockedUntil) - Date.parse(itemA.lockedAt)).toBe(7_200_000);
    expect(addedA.body.cart.totals.totalCents).toBe(itemA.finalPriceCents * 2);

    const addedB = await addToCart(customer.token, listingB.id, 1);
    expect(addedB.status).toBe(201);
    expect(addedB.body.cart.items).toHaveLength(2);
    const itemsByListing = new Map<number, (typeof addedB.body.cart.items)[number]>(
      addedB.body.cart.items.map((item: { listingId: number }) => [item.listingId, item]),
    );
    expect(itemsByListing.get(listingA.id)?.listing.shopId).toBe(listingA.shopId);
    expect(itemsByListing.get(listingB.id)?.listing.shopId).toBe(listingB.shopId);

    const updatedA = await request(app)
      .patch(`/api/cart/items/${itemA.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ quantity: 3 });
    expect(updatedA.status).toBe(200);
    const updatedItemA = updatedA.body.cart.items.find(
      (item: { listingId: number }) => item.listingId === listingA.id,
    );
    expect(updatedItemA.quantity).toBe(3);
    expect(updatedItemA.lockedUntil).toBe(itemA.lockedUntil);
    expect(updatedItemA.finalPriceCents).toBe(itemA.finalPriceCents);

    const reAddedA = await addToCart(customer.token, listingA.id, 2);
    expect(reAddedA.status).toBe(201);
    const reAddedItemA = reAddedA.body.cart.items.find(
      (item: { listingId: number }) => item.listingId === listingA.id,
    );
    expect(reAddedItemA.quantity).toBe(2);
    expect(reAddedItemA.lockedUntil).toBe(itemA.lockedUntil);

    const tooMany = await request(app)
      .patch(`/api/cart/items/${itemA.id}`)
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ quantity: 99 });
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('OUT_OF_STOCK');

    const otherCustomer = await register(
      'cart_customer_2',
      'cartc2@example.com',
      'CUSTOMER',
    );
    const foreignDelete = await request(app)
      .delete(`/api/cart/items/${itemA.id}`)
      .set('Authorization', `Bearer ${otherCustomer.token}`);
    expect(foreignDelete.status).toBe(404);

    const itemB = addedB.body.cart.items.find(
      (item: { listingId: number }) => item.listingId === listingB.id,
    );
    const removedB = await request(app)
      .delete(`/api/cart/items/${itemB.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(removedB.status).toBe(200);
    expect(removedB.body.cart.items).toHaveLength(1);
    expect(removedB.body.cart.items[0].listingId).toBe(listingA.id);
  });

  it('rejects unavailable listings and invalid quantities when adding to cart', async () => {
    const customer = await register('cart_invalid', 'carti@example.com', 'CUSTOMER');
    const listing = await createVendorShopWithListing('inv', {
      title: 'Limited Game',
      basePriceCents: 1500,
      stock: 2,
    });

    const tooMany = await addToCart(customer.token, listing.id, 3);
    expect(tooMany.status).toBe(409);
    expect(tooMany.body.error.code).toBe('OUT_OF_STOCK');

    const invalidQty = await addToCart(customer.token, listing.id, 0);
    expect(invalidQty.status).toBe(400);

    const missing = await addToCart(customer.token, 9999, 1);
    expect(missing.status).toBe(404);

    testContext.context.db
      .prepare('UPDATE listings SET is_active = 0 WHERE id = ?')
      .run(listing.id);
    const inactive = await addToCart(customer.token, listing.id, 1);
    expect(inactive.status).toBe(409);
    expect(inactive.body.error.code).toBe('LISTING_UNAVAILABLE');
  });

  it('marks expired locks, blocks checkout, and refreshes expired locks to current prices', async () => {
    const customer = await register('lock_customer', 'lockc@example.com', 'CUSTOMER');
    const listing = await createVendorShopWithListing('lock', {
      title: 'Locked Game',
      basePriceCents: 4000,
      stock: 5,
    });
    const added = await addToCart(customer.token, listing.id, 1);
    const item = added.body.cart.items[0];
    expect(item.expired).toBe(false);

    const expiredAt = new Date(Date.now() - 60_000).toISOString();
    testContext.context.db
      .prepare(
        `UPDATE cart_items
         SET locked_until = ?, final_price_cents = 1, base_price_cents = 1
         WHERE id = ?`,
      )
      .run(expiredAt, item.id);

    const cart = await getCart(customer.token);
    expect(cart.body.cart.items[0].expired).toBe(true);

    const checkout = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(checkout.status).toBe(409);
    expect(checkout.body.error.code).toBe('PRICE_LOCK_EXPIRED');

    const refreshed = await request(app)
      .post(`/api/cart/items/${item.id}/refresh`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(refreshed.status).toBe(200);
    const refreshedItem = refreshed.body.cart.items[0];
    expect(refreshedItem.expired).toBe(false);
    expect(refreshedItem.finalPriceCents).toBeGreaterThan(1);
    expect(refreshedItem.basePriceCents).toBe(4000);
    expect(Date.parse(refreshedItem.lockedUntil)).toBeGreaterThan(Date.now());
  });

  it('checks out multi-shop carts atomically, sends confirmation email, decrements stock, and resets luck/pity', async () => {
    const customer = await register('buyer', 'buyer@example.com', 'CUSTOMER');
    const listingA = await createVendorShopWithListing('checkout_a', {
      title: 'Checkout Game A',
      basePriceCents: 5000,
      stock: 5,
    });
    const listingB = await createVendorShopWithListing('checkout_b', {
      title: 'Checkout Game B',
      basePriceCents: 2000,
      stock: 3,
      platform: 'EPIC',
    });
    const listingUntouched = await createVendorShopWithListing('checkout_c', {
      title: 'Untouched Game',
      basePriceCents: 1000,
      stock: 4,
    });

    const addedA = await addToCart(customer.token, listingA.id, 2);
    const addedB = await addToCart(customer.token, listingB.id, 1);
    const finalCart = addedB.body.cart as {
      totals: { subtotalCents: number; taxCents: number; marginCents: number; totalCents: number };
      items: Array<{ listingId: number; finalPriceCents: number; quantity: number }>;
    };
    expect(addedA.status).toBe(201);
    expect(finalCart.items).toHaveLength(2);

    // Seed misleading luck/pity state to verify purchase reset.
    testContext.context.db
      .prepare('UPDATE user_luck SET accumulated_active_seconds = 1800 WHERE user_id = ?')
      .run(customer.userId);
    await getCart(customer.token);
    await request(app)
      .get(`/api/listings/${listingUntouched.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    testContext.context.db
      .prepare('UPDATE user_prices SET pity_count = 5 WHERE user_id = ?')
      .run(customer.userId);

    const emailsBefore = testContext.context.mail.list().length;
    const stockEvents: Array<{ listingId: number; stock: number }> = [];
    const orderEvents: Array<Record<string, unknown>> = [];
    const unsubscribeStock = testContext.context.realtimeBus.onStockUpdated((event) =>
      stockEvents.push(event),
    );
    const unsubscribeOrder = testContext.context.realtimeBus.onOrderUpdated((event) =>
      orderEvents.push(event as unknown as Record<string, unknown>),
    );

    const checkout = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);

    expect(checkout.status).toBe(201);
    const order = checkout.body.order;
    expect(order).toMatchObject({
      userId: customer.userId,
      status: 'PENDING',
      subtotalCents: finalCart.totals.subtotalCents,
      taxCents: finalCart.totals.taxCents,
      marginCents: finalCart.totals.marginCents,
      totalCents: finalCart.totals.totalCents,
      deliveredAt: null,
    });
    expect(Date.parse(order.deliversAt) - Date.parse(order.paidAt)).toBe(60_000);
    expect(order.items).toHaveLength(2);

    const keys: string[] = [];
    for (const item of order.items) {
      expect(item.keys).toHaveLength(item.quantity);
      keys.push(...item.keys);
    }
    expect(new Set(keys).size).toBe(keys.length);
    for (const key of keys) {
      expect(key).toMatch(/^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
    }

    const stocks = testContext.context.db
      .prepare('SELECT id, stock FROM listings ORDER BY id')
      .all() as Array<{ id: number; stock: number }>;
    expect(stocks.find((row) => row.id === listingA.id)?.stock).toBe(3);
    expect(stocks.find((row) => row.id === listingB.id)?.stock).toBe(2);
    expect(stocks.find((row) => row.id === listingUntouched.id)?.stock).toBe(4);

    const cartAfter = await getCart(customer.token);
    expect(cartAfter.body.cart.items).toHaveLength(0);

    const luck = testContext.context.db
      .prepare('SELECT accumulated_active_seconds FROM user_luck WHERE user_id = ?')
      .get(customer.userId) as { accumulated_active_seconds: number };
    expect(luck.accumulated_active_seconds).toBe(0);

    const pityRows = testContext.context.db
      .prepare('SELECT listing_id, pity_count FROM user_prices WHERE user_id = ?')
      .all(customer.userId) as Array<{ listing_id: number; pity_count: number }>;
    expect(pityRows.find((row) => row.listing_id === listingA.id)?.pity_count ?? 0).toBe(0);
    expect(pityRows.find((row) => row.listing_id === listingB.id)?.pity_count ?? 0).toBe(0);
    expect(pityRows.find((row) => row.listing_id === listingUntouched.id)?.pity_count).toBe(5);

    const emailsAfter = testContext.context.mail.list();
    expect(emailsAfter.length).toBe(emailsBefore + 1);
    const confirmation = emailsAfter[0];
    expect(confirmation?.template).toBe('order_confirmation');
    expect(confirmation?.toEmail).toBe('buyer@example.com');
    expect(confirmation?.subject).toContain(`Order #${order.id}`);
    for (const key of keys) {
      expect(confirmation?.bodyText).toContain(key);
    }
    expect(confirmation?.bodyText).toContain('€');
    expect(
      fs.existsSync(path.join(testContext.context.config.mailOutboxDir, `email-${confirmation?.id}.eml`)),
    ).toBe(true);

    expect(stockEvents).toEqual(
      expect.arrayContaining([
        { listingId: listingA.id, stock: 3 },
        { listingId: listingB.id, stock: 2 },
      ]),
    );

    const orders = await request(app)
      .get('/api/orders')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(orders.status).toBe(200);
    expect(orders.body.orders).toHaveLength(1);
    expect(orders.body.orders[0].id).toBe(order.id);

    const detail = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(detail.status).toBe(200);
    expect(detail.body.order.items).toHaveLength(2);

    const otherCustomer = await register('nosy', 'nosy@example.com', 'CUSTOMER');
    const foreign = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${otherCustomer.token}`);
    expect(foreign.status).toBe(404);

    const future = new Date(Date.parse(order.deliversAt) + 1000);
    const delivered = testContext.context.orderService.deliverDueOrders(future);
    unsubscribeStock();
    unsubscribeOrder();
    expect(delivered).toHaveLength(1);
    expect(delivered[0]?.status).toBe('DELIVERED');
    expect(delivered[0]?.deliveredAt).toBe(future.toISOString());

    expect(orderEvents).toHaveLength(1);
    expect(orderEvents[0]).toMatchObject({
      orderId: order.id,
      userId: customer.userId,
      status: 'DELIVERED',
      deliversAt: order.deliversAt,
      deliveredAt: future.toISOString(),
    });
    expect(orderEvents[0]?.['shopIds']).toEqual(
      expect.arrayContaining([listingA.shopId, listingB.shopId]),
    );

    const deliveredDetail = await request(app)
      .get(`/api/orders/${order.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(deliveredDetail.body.order.status).toBe('DELIVERED');
    expect(deliveredDetail.body.order.deliveredAt).toBe(future.toISOString());
  });

  it('rolls back checkout entirely on empty cart, unavailable listing, or insufficient stock', async () => {
    const customer = await register('rollback', 'rollback@example.com', 'CUSTOMER');
    const listingA = await createVendorShopWithListing('rb_a', {
      title: 'Rollback A',
      basePriceCents: 3000,
      stock: 5,
    });
    const listingB = await createVendorShopWithListing('rb_b', {
      title: 'Rollback B',
      basePriceCents: 2000,
      stock: 3,
    });

    const empty = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(empty.status).toBe(400);
    expect(empty.body.error.code).toBe('CART_EMPTY');

    await addToCart(customer.token, listingA.id, 1);
    await addToCart(customer.token, listingB.id, 2);

    testContext.context.db.prepare('UPDATE listings SET stock = 1 WHERE id = ?').run(listingB.id);

    const outOfStock = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(outOfStock.status).toBe(409);
    expect(outOfStock.body.error.code).toBe('OUT_OF_STOCK');

    const ordersCount = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM orders')
      .get() as { count: number };
    expect(ordersCount.count).toBe(0);
    const stockA = testContext.context.db
      .prepare('SELECT stock FROM listings WHERE id = ?')
      .get(listingA.id) as { stock: number };
    expect(stockA.stock).toBe(5);
    const cart = await getCart(customer.token);
    expect(cart.body.cart.items).toHaveLength(2);

    testContext.context.db.prepare('UPDATE listings SET stock = 3 WHERE id = ?').run(listingB.id);
    testContext.context.db
      .prepare('UPDATE listings SET is_active = 0 WHERE id = ?')
      .run(listingA.id);
    const unavailable = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(unavailable.status).toBe(409);
    expect(unavailable.body.error.code).toBe('LISTING_UNAVAILABLE');
    const ordersCountAfter = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM orders')
      .get() as { count: number };
    expect(ordersCountAfter.count).toBe(0);
  });

  it('serves vendors only orders containing their own shop items with own totals', async () => {
    const customer = await register('vendor_order_buyer', 'vob@example.com', 'CUSTOMER');
    const listingA = await createVendorShopWithListing('vo_a', {
      title: 'Vendor Order A',
      basePriceCents: 3000,
      stock: 5,
    });
    const listingB = await createVendorShopWithListing('vo_b', {
      title: 'Vendor Order B',
      basePriceCents: 2000,
      stock: 5,
    });

    const cartA = await addToCart(customer.token, listingA.id, 2);
    const cartAB = await addToCart(customer.token, listingB.id, 1);
    expect(cartA.status).toBe(201);
    expect(cartAB.status).toBe(201);

    const checkout = await request(app)
      .post('/api/orders/checkout')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(checkout.status).toBe(201);
    const orderId = checkout.body.order.id as number;

    const vendorAOrders = await request(app)
      .get('/api/vendor/orders')
      .set('Authorization', `Bearer ${listingA.vendorToken}`);
    expect(vendorAOrders.status).toBe(200);
    expect(vendorAOrders.body.orders).toHaveLength(1);
    expect(vendorAOrders.body.orders[0].id).toBe(orderId);
    expect(vendorAOrders.body.orders[0].items).toHaveLength(1);
    expect(vendorAOrders.body.orders[0].items[0]).toMatchObject({
      shopId: listingA.shopId,
      titleSnapshot: 'Vendor Order A',
      quantity: 2,
    });
    const itemA = vendorAOrders.body.orders[0].items[0];
    expect(vendorAOrders.body.orders[0].totalCents).toBe(itemA.finalPriceCents * 2);

    const vendorBOrders = await request(app)
      .get('/api/vendor/orders')
      .set('Authorization', `Bearer ${listingB.vendorToken}`);
    expect(vendorBOrders.status).toBe(200);
    expect(vendorBOrders.body.orders).toHaveLength(1);
    expect(vendorBOrders.body.orders[0].items).toHaveLength(1);
    expect(vendorBOrders.body.orders[0].items[0].shopId).toBe(listingB.shopId);

    const customerVendorOrders = await request(app)
      .get('/api/vendor/orders')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(customerVendorOrders.status).toBe(403);
  });

  it('serves admin-only dev mailbox endpoints', async () => {
    const customer = await register('mailbox_customer', 'mailbox@example.com', 'CUSTOMER');
    seedAdmin(testContext.context.db, {
      username: 'mail_admin',
      email: 'mail_admin@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    });
    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'mail_admin', password: 'AdminPass123!' });
    const adminToken = login.body.token as string;

    const forbidden = await request(app)
      .get('/api/dev/mailbox')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(forbidden.status).toBe(403);

    const unauthorized = await request(app).get('/api/dev/mailbox');
    expect(unauthorized.status).toBe(401);

    const list = await request(app)
      .get('/api/dev/mailbox')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.emails).toHaveLength(1);
    expect(list.body.emails[0]).toMatchObject({
      toEmail: 'mailbox@example.com',
      template: 'welcome',
    });

    const emailId = list.body.emails[0].id as number;
    const detail = await request(app)
      .get(`/api/dev/mailbox/${emailId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(detail.status).toBe(200);
    expect(detail.body.email.id).toBe(emailId);

    const missing = await request(app)
      .get('/api/dev/mailbox/9999')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });
});

describe('OrderScheduler', () => {
  it('sweeps immediately on start and at each poll interval', () => {
    vi.useFakeTimers();
    try {
      const deliver = vi.fn(() => []);
      const scheduler = new OrderScheduler({
        deliverDueOrders: deliver,
        pollMs: 500,
        onError: vi.fn(),
      });
      scheduler.start();
      expect(deliver).toHaveBeenCalledTimes(1);
      vi.advanceTimersByTime(1500);
      expect(deliver).toHaveBeenCalledTimes(4);
      scheduler.stop();
      vi.advanceTimersByTime(1500);
      expect(deliver).toHaveBeenCalledTimes(4);
    } finally {
      vi.useRealTimers();
    }
  });
});
