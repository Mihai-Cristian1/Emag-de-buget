import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createTestContext, type TestContext } from './helpers';

interface PricePayload {
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  luckFactor: number;
  pityCount: number;
  rolledAt: string;
}

function expectValidPrice(price: PricePayload): void {
  expect(price.basePriceCents).toBeGreaterThan(0);
  expect(Number.isInteger(price.basePriceCents)).toBe(true);
  expect(price.taxCents).toBe(Math.round(price.basePriceCents * 0.19));
  expect(price.marginRate).toBeGreaterThanOrEqual(-0.2);
  expect(price.marginRate).toBeLessThanOrEqual(0.5);
  expect(price.marginCents).toBe(Math.round(price.basePriceCents * price.marginRate));
  expect(price.finalPriceCents).toBe(
    Math.max(1, price.basePriceCents + price.taxCents + price.marginCents),
  );
  expect(price.luckFactor).toBeGreaterThanOrEqual(0);
  expect(price.luckFactor).toBeLessThanOrEqual(1);
  expect(price.pityCount).toBeGreaterThanOrEqual(0);
  expect(Number.isNaN(Date.parse(price.rolledAt))).toBe(false);
}

describe('Personalized pricing API', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    testContext = createTestContext();
    app = createApp(testContext.context);
  });

  afterEach(() => {
    testContext.cleanup();
  });

  async function setupListing(): Promise<{
    customerToken: string;
    secondCustomerToken: string;
    vendorToken: string;
    listingId: number;
    shopId: number;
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

    const customer = await register('price_customer', 'pricec@example.com', 'CUSTOMER');
    const secondCustomer = await register('price_customer_2', 'pricec2@example.com', 'CUSTOMER');
    const vendor = await register('price_vendor', 'pricev@example.com', 'VENDOR');
    testContext.context.db
      .prepare(`UPDATE users SET approval_status = 'APPROVED' WHERE id = ?`)
      .run(vendor.userId);

    const shopResponse = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: 'Price Shop', description: 'Price testing' });
    expect(shopResponse.status).toBe(201);

    const listingResponse = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        title: 'Priced Game',
        platform: 'STEAM',
        description: 'A game with a personalized price',
        basePriceCents: 5000,
        stock: 10,
      });
    expect(listingResponse.status).toBe(201);

    return {
      customerToken: customer.token,
      secondCustomerToken: secondCustomer.token,
      vendorToken: vendor.token,
      listingId: listingResponse.body.listing.id as number,
      shopId: shopResponse.body.shop.id as number,
    };
  }

  it('includes a personalized price breakdown in catalog, shop, and listing detail responses', async () => {
    const setup = await setupListing();

    const catalog = await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(catalog.status).toBe(200);
    expect(catalog.body.listings).toHaveLength(1);
    expectValidPrice(catalog.body.listings[0].price as PricePayload);
    expect(catalog.body.listings[0].price.basePriceCents).toBe(5000);

    const shop = await request(app)
      .get(`/api/shops/${setup.shopId}`)
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(shop.status).toBe(200);
    expect(shop.body.listings).toHaveLength(1);
    expectValidPrice(shop.body.listings[0].price as PricePayload);

    const detail = await request(app)
      .get(`/api/listings/${setup.listingId}`)
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(detail.status).toBe(200);
    expectValidPrice(detail.body.listing.price as PricePayload);
    expect(detail.body.recentRolls).toHaveLength(1);
    expect(detail.body.recentRolls[0]).toMatchObject({
      listingId: setup.listingId,
      userId: expect.any(Number),
      forcedPity: false,
    });

    const history = await request(app)
      .get(`/api/listings/${setup.listingId}/price-history`)
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(history.status).toBe(200);
    expect(history.body.rolls).toHaveLength(1);

    const unauthorized = await request(app).get(
      `/api/listings/${setup.listingId}/price-history`,
    );
    expect(unauthorized.status).toBe(401);
  });

  it('stores prices separately per user and keeps them in sync with vendor base price changes', async () => {
    const setup = await setupListing();

    await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${setup.customerToken}`);
    await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${setup.secondCustomerToken}`);

    const prices = testContext.context.db
      .prepare('SELECT user_id, listing_id, base_price_cents FROM user_prices')
      .all() as Array<{ user_id: number; listing_id: number; base_price_cents: number }>;
    expect(prices).toHaveLength(2);
    expect(new Set(prices.map((row) => row.user_id)).size).toBe(2);
    expect(prices.every((row) => row.listing_id === setup.listingId)).toBe(true);

    const updated = await request(app)
      .patch(`/api/vendor/listings/${setup.listingId}`)
      .set('Authorization', `Bearer ${setup.vendorToken}`)
      .send({ basePriceCents: 7000 });
    expect(updated.status).toBe(200);

    const refreshed = await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(refreshed.status).toBe(200);
    expectValidPrice(refreshed.body.listings[0].price as PricePayload);
    expect(refreshed.body.listings[0].price.basePriceCents).toBe(7000);

    const detail = await request(app)
      .get(`/api/listings/${setup.listingId}`)
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(detail.body.recentRolls.length).toBe(2);
  });

  it('rejects price history requests for missing or invalid listings', async () => {
    const setup = await setupListing();

    const missing = await request(app)
      .get('/api/listings/9999/price-history')
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(missing.status).toBe(404);

    const invalid = await request(app)
      .get('/api/listings/not-a-number/price-history')
      .set('Authorization', `Bearer ${setup.customerToken}`);
    expect(invalid.status).toBe(400);
  });
});
