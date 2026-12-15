import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { EngagementService } from '../src/services/engagementService';
import { PricingEngine, type RandomSource } from '../src/services/pricingEngine';
import { PricingService } from '../src/services/pricingService';
import { createTestContext, type TestContext } from './helpers';

class FixedRandom implements RandomSource {
  value = 0.5;

  next(): number {
    return this.value;
  }
}

interface Ids {
  customerId: number;
  activeListing1: number;
  activeListing2: number;
  inactiveListing: number;
  hiddenShopListing: number;
}

describe('PricingService persistence and pricing rules', () => {
  let testContext: TestContext;
  let engagement: EngagementService;
  let pricing: PricingService;
  let random: FixedRandom;
  let now: Date;
  let ids: Ids;

  beforeEach(() => {
    testContext = createTestContext();
    now = new Date('2026-06-01T12:00:00.000Z');
    const nowIso = now.toISOString();
    const db = testContext.context.db;

    const insertUser = (
      username: string,
      email: string,
      role: string,
      approval = 'APPROVED',
    ): number => {
      const result = db
        .prepare(
          `INSERT INTO users (username, email, password_hash, role, approval_status, is_active, created_at, updated_at)
           VALUES (?, ?, 'hash', ?, ?, 1, ?, ?)`,
        )
        .run(username, email, role, approval, nowIso, nowIso);
      const id = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO user_luck (user_id, accumulated_active_seconds, last_heartbeat_at, last_access_at, updated_at)
         VALUES (?, 0, ?, ?, ?)`,
      ).run(id, nowIso, nowIso, nowIso);
      return id;
    };

    const customerId = insertUser('pricing_customer', 'pc@example.com', 'CUSTOMER');
    const vendorId = insertUser('pricing_vendor', 'pv@example.com', 'VENDOR');
    const hiddenVendorId = insertUser('hidden_vendor', 'hv@example.com', 'VENDOR');

    const shopId = Number(
      db
        .prepare(
          `INSERT INTO shops (owner_id, name, description, is_active, created_at, updated_at)
           VALUES (?, 'Pricing Shop', '', 1, ?, ?)`,
        )
        .run(vendorId, nowIso, nowIso).lastInsertRowid,
    );
    const hiddenShopId = Number(
      db
        .prepare(
          `INSERT INTO shops (owner_id, name, description, is_active, created_at, updated_at)
           VALUES (?, 'Hidden Shop', '', 0, ?, ?)`,
        )
        .run(hiddenVendorId, nowIso, nowIso).lastInsertRowid,
    );

    const insertListing = (
      shopIdValue: number,
      title: string,
      basePriceCents: number,
      isActive: number,
    ): number =>
      Number(
        db
          .prepare(
            `INSERT INTO listings (shop_id, title, platform, description, base_price_cents, stock, is_active, created_at, updated_at)
             VALUES (?, ?, 'STEAM', '', ?, 10, ?, ?, ?)`,
          )
          .run(shopIdValue, title, basePriceCents, isActive, nowIso, nowIso).lastInsertRowid,
      );

    ids = {
      customerId,
      activeListing1: insertListing(shopId, 'Active One', 5000, 1),
      activeListing2: insertListing(shopId, 'Active Two', 2000, 1),
      inactiveListing: insertListing(shopId, 'Inactive', 1000, 0),
      hiddenShopListing: insertListing(hiddenShopId, 'Hidden Shop Game', 3000, 1),
    };

    random = new FixedRandom();
    const engine = new PricingEngine({ rng: random });
    engagement = new EngagementService({ db, now: () => now });
    pricing = new PricingService({
      db,
      engagementService: engagement,
      engine,
      now: () => now,
    });
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('ensures prices only for active listings in active shops', () => {
    pricing.ensureUserPrices(ids.customerId);

    const rows = testContext.context.db
      .prepare('SELECT listing_id FROM user_prices WHERE user_id = ? ORDER BY listing_id')
      .all(ids.customerId) as Array<{ listing_id: number }>;
    expect(rows.map((row) => row.listing_id)).toEqual([
      ids.activeListing1,
      ids.activeListing2,
    ]);

    const price = pricing.getUserPrice(ids.customerId, ids.activeListing1);
    expect(price.finalPriceCents).toBe(
      price.basePriceCents + price.taxCents + price.marginCents,
    );
    expect(price.rolledAt).toBe(now.toISOString());

    const rolls = pricing.getPriceHistory(ids.customerId, ids.activeListing1);
    expect(rolls).toHaveLength(1);
  });

  it('persists luck factor and pity progression when rolling', () => {
    testContext.context.db
      .prepare('UPDATE user_luck SET accumulated_active_seconds = 1800 WHERE user_id = ?')
      .run(ids.customerId);

    random.value = 0.95; // +50% unfavorable
    const breakdown = pricing.rollForUserListing(ids.customerId, ids.activeListing1);

    expect(breakdown.luckFactor).toBe(0.5);
    expect(breakdown.marginRate).toBe(0.5);
    expect(breakdown.marginCents).toBe(2500);
    expect(breakdown.taxCents).toBe(950);
    expect(breakdown.finalPriceCents).toBe(8450);
    expect(breakdown.pityCount).toBe(1);

    const history = pricing.getPriceHistory(ids.customerId, ids.activeListing1);
    expect(history[0]).toMatchObject({
      marginRate: 0.5,
      luckFactor: 0.5,
      pityBefore: 0,
      pityAfter: 1,
      forcedPity: false,
    });
  });

  it('forces a negative margin when pity reaches the threshold', () => {
    pricing.ensureUserPrices(ids.customerId);
    testContext.context.db
      .prepare('UPDATE user_prices SET pity_count = 10 WHERE user_id = ? AND listing_id = ?')
      .run(ids.customerId, ids.activeListing1);

    random.value = 0.5; // forced draw second negative tier (-10%)
    const breakdown = pricing.rollForUserListing(ids.customerId, ids.activeListing1);

    expect(breakdown.marginRate).toBe(-0.1);
    expect(breakdown.marginCents).toBe(-500);
    expect(breakdown.finalPriceCents).toBe(5450);
    expect(breakdown.pityCount).toBe(0);

    const history = pricing.getPriceHistory(ids.customerId, ids.activeListing1);
    expect(history[0]).toMatchObject({
      pityBefore: 10,
      pityAfter: 0,
      forcedPity: true,
      marginRate: -0.1,
    });
  });

  it('re-rolls a user price when the vendor base price changes', () => {
    random.value = 0.1; // 0% margin
    const initial = pricing.getUserPrice(ids.customerId, ids.activeListing1);
    expect(initial).toMatchObject({
      basePriceCents: 5000,
      taxCents: 950,
      marginRate: 0,
      marginCents: 0,
      finalPriceCents: 5950,
    });

    testContext.context.db
      .prepare('UPDATE listings SET base_price_cents = 6000 WHERE id = ?')
      .run(ids.activeListing1);

    const updated = pricing.getUserPrice(ids.customerId, ids.activeListing1);
    expect(updated).toMatchObject({
      basePriceCents: 6000,
      taxCents: 1140,
      marginRate: 0,
      marginCents: 0,
      finalPriceCents: 7140,
    });
    expect(pricing.getPriceHistory(ids.customerId, ids.activeListing1)).toHaveLength(2);
  });

  it('rolls all active listings for a user and returns listing prices', () => {
    const prices = pricing.rollAllForUser(ids.customerId);
    expect(prices.map((entry) => entry.listingId)).toEqual([
      ids.activeListing1,
      ids.activeListing2,
    ]);
    for (const entry of prices) {
      expect(entry.price.finalPriceCents).toBe(
        entry.price.basePriceCents + entry.price.taxCents + entry.price.marginCents,
      );
    }

    const count = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM user_prices WHERE user_id = ?')
      .get(ids.customerId) as { count: number };
    expect(count.count).toBe(2);
  });

  it('prunes price roll history to the configured maximum', () => {
    for (let index = 0; index < 105; index += 1) {
      pricing.rollForUserListing(ids.customerId, ids.activeListing1);
    }
    const count = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM price_rolls WHERE user_id = ? AND listing_id = ?')
      .get(ids.customerId, ids.activeListing1) as { count: number };
    expect(count.count).toBe(100);
  });

  it('resets luck and all pity counters after 5 days of inactivity before rolling', () => {
    const db = testContext.context.db;
    pricing.ensureUserPrices(ids.customerId);
    db.prepare(
      `UPDATE user_luck
       SET accumulated_active_seconds = 1800, last_access_at = ?
       WHERE user_id = ?`,
    ).run(new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString(), ids.customerId);
    db.prepare('UPDATE user_prices SET pity_count = 7 WHERE user_id = ?').run(ids.customerId);

    random.value = 0.95; // +50% unfavorable
    const breakdown = pricing.rollForUserListing(ids.customerId, ids.activeListing1);

    expect(breakdown.luckFactor).toBe(0);
    expect(breakdown.pityCount).toBe(1);

    const history = pricing.getPriceHistory(ids.customerId, ids.activeListing1);
    expect(history[0]).toMatchObject({
      luckFactor: 0,
      pityBefore: 0,
      pityAfter: 1,
    });

    const luck = db
      .prepare('SELECT accumulated_active_seconds FROM user_luck WHERE user_id = ?')
      .get(ids.customerId) as { accumulated_active_seconds: number };
    expect(luck.accumulated_active_seconds).toBe(0);

    const remainingPity = db
      .prepare('SELECT listing_id, pity_count FROM user_prices WHERE user_id = ? ORDER BY listing_id')
      .all(ids.customerId) as Array<{ listing_id: number; pity_count: number }>;
    expect(remainingPity.find((row) => row.listing_id === ids.activeListing2)?.pity_count).toBe(0);
  });

  it('resets luck and only the purchased listings pity after a purchase', () => {
    const db = testContext.context.db;
    pricing.ensureUserPrices(ids.customerId);
    db.prepare(
      `UPDATE user_luck
       SET accumulated_active_seconds = 1234
       WHERE user_id = ?`,
    ).run(ids.customerId);
    db.prepare(
      `UPDATE user_prices SET pity_count = 5 WHERE user_id = ? AND listing_id = ?`,
    ).run(ids.customerId, ids.activeListing1);
    db.prepare(
      `UPDATE user_prices SET pity_count = 6 WHERE user_id = ? AND listing_id = ?`,
    ).run(ids.customerId, ids.activeListing2);

    engagement.resetAfterPurchase(ids.customerId, [ids.activeListing1], now);

    const luck = db
      .prepare('SELECT accumulated_active_seconds, last_access_at FROM user_luck WHERE user_id = ?')
      .get(ids.customerId) as { accumulated_active_seconds: number; last_access_at: string };
    expect(luck.accumulated_active_seconds).toBe(0);
    expect(luck.last_access_at).toBe(now.toISOString());

    const pityRows = db
      .prepare('SELECT listing_id, pity_count FROM user_prices WHERE user_id = ? ORDER BY listing_id')
      .all(ids.customerId) as Array<{ listing_id: number; pity_count: number }>;
    expect(pityRows.find((row) => row.listing_id === ids.activeListing1)?.pity_count).toBe(0);
    expect(pityRows.find((row) => row.listing_id === ids.activeListing2)?.pity_count).toBe(6);
  });
});
