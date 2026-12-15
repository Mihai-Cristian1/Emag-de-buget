import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runMigrations } from '../src/db/migrate';
import { createTestContext, type TestContext } from './helpers';

interface TableRow {
  name: string;
}

describe('SQLite schema migrations', () => {
  let testContext: TestContext;

  beforeEach(() => {
    testContext = createTestContext();
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('creates all domain tables and is idempotent', () => {
    const { db } = testContext.context;
    runMigrations(db);

    const tables = (
      db
        .prepare(`SELECT name FROM sqlite_master WHERE type = 'table'`)
        .all() as TableRow[]
    ).map((row) => row.name);

    expect(tables).toEqual(
      expect.arrayContaining([
        'schema_migrations',
        'users',
        'user_luck',
        'shops',
        'listings',
        'user_prices',
        'price_rolls',
        'cart_items',
        'orders',
        'order_items',
        'order_item_keys',
        'emails',
      ]),
    );

    const applied = db
      .prepare('SELECT COUNT(*) AS count FROM schema_migrations')
      .get() as { count: number };
    expect(applied.count).toBe(1);
  });

  it('enforces foreign keys and cascades shop deletion to listings', () => {
    const { db } = testContext.context;
    const now = new Date().toISOString();

    const userId = Number(
      db
        .prepare(
          `INSERT INTO users (username, email, password_hash, role, approval_status, is_active, created_at, updated_at)
           VALUES ('vendor1', 'vendor1@example.com', 'hash', 'VENDOR', 'APPROVED', 1, ?, ?)`,
        )
        .run(now, now).lastInsertRowid,
    );

    const shopId = Number(
      db
        .prepare(
          `INSERT INTO shops (owner_id, name, description, is_active, created_at, updated_at)
           VALUES (?, 'Shop One', '', 1, ?, ?)`,
        )
        .run(userId, now, now).lastInsertRowid,
    );

    db.prepare(
      `INSERT INTO listings (shop_id, title, platform, description, base_price_cents, stock, is_active, created_at, updated_at)
       VALUES (?, 'Test Game', 'STEAM', '', 1000, 5, 1, ?, ?)`,
    ).run(shopId, now, now);

    expect(() =>
      db.prepare(
        `INSERT INTO listings (shop_id, title, platform, description, base_price_cents, stock, is_active, created_at, updated_at)
         VALUES (9999, 'Bad Game', 'STEAM', '', 1000, 5, 1, ?, ?)`,
      ).run(now, now),
    ).toThrow();

    db.prepare('DELETE FROM shops WHERE id = ?').run(shopId);
    const listings = db
      .prepare('SELECT COUNT(*) AS count FROM listings')
      .get() as { count: number };
    expect(listings.count).toBe(0);
  });
});
