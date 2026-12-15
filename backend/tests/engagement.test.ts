import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { EngagementService } from '../src/services/engagementService';
import { createTestContext, type TestContext } from './helpers';

interface UserIdRow {
  id: number;
}

describe('Engagement heartbeat and luck accumulation', () => {
  let testContext: TestContext;
  let engagement: EngagementService;
  let currentTime: Date;
  let userId: number;

  beforeEach(() => {
    testContext = createTestContext();
    currentTime = new Date('2026-01-01T10:00:00.000Z');
    engagement = new EngagementService({
      db: testContext.context.db,
      now: () => currentTime,
    });

    const nowIso = currentTime.toISOString();
    const result = testContext.context.db
      .prepare(
        `INSERT INTO users (username, email, password_hash, role, approval_status, is_active, created_at, updated_at)
         VALUES ('heartbeat_user', 'heartbeat@example.com', 'hash', 'CUSTOMER', 'APPROVED', 1, ?, ?)`,
      )
      .run(nowIso, nowIso);
    userId = Number(result.lastInsertRowid);
    testContext.context.db
      .prepare(
        `INSERT INTO user_luck (user_id, accumulated_active_seconds, last_heartbeat_at, last_access_at, updated_at)
         VALUES (?, 0, ?, ?, ?)`,
      )
      .run(userId, nowIso, nowIso, nowIso);
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('accumulates active seconds with a 30-second heartbeat credit cap and caps at 60 minutes', () => {
    currentTime = new Date('2026-01-01T10:00:15.000Z');
    const first = engagement.heartbeat(userId);
    expect(first.accumulatedActiveSeconds).toBe(15);
    expect(first.luckFactor).toBeCloseTo(15 / 3600, 8);

    currentTime = new Date('2026-01-01T10:00:55.000Z');
    const capped = engagement.heartbeat(userId);
    expect(capped.accumulatedActiveSeconds).toBe(45);

    testContext.context.db
      .prepare('UPDATE user_luck SET accumulated_active_seconds = 3590 WHERE user_id = ?')
      .run(userId);
    currentTime = new Date('2026-01-01T10:01:05.000Z');
    const maxed = engagement.heartbeat(userId);
    expect(maxed.accumulatedActiveSeconds).toBe(3600);
    expect(maxed.luckFactor).toBe(1);
  });

  it('ignores non-positive elapsed time', () => {
    currentTime = new Date('2026-01-01T09:59:50.000Z');
    const result = engagement.heartbeat(userId);
    expect(result.accumulatedActiveSeconds).toBe(0);
  });

  it('resets luck and pity after more than 5 days of inactivity', () => {
    const db = testContext.context.db;
    const nowIso = currentTime.toISOString();

    const shopResult = db
      .prepare(
        `INSERT INTO shops (owner_id, name, description, is_active, created_at, updated_at)
         VALUES (?, 'Test Shop', '', 1, ?, ?)`,
      )
      .run(userId, nowIso, nowIso);
    const listingResult = db
      .prepare(
        `INSERT INTO listings (shop_id, title, platform, description, base_price_cents, stock, is_active, created_at, updated_at)
         VALUES (?, 'Game', 'STEAM', '', 1000, 1, 1, ?, ?)`,
      )
      .run(Number(shopResult.lastInsertRowid), nowIso, nowIso);
    db.prepare(
      `INSERT INTO user_prices
         (user_id, listing_id, base_price_cents, tax_cents, margin_rate, margin_cents, final_price_cents, luck_factor, pity_count, rolled_at)
       VALUES (?, ?, 1000, 190, 0.1, 100, 1290, 0.5, 7, ?)`,
    ).run(userId, Number(listingResult.lastInsertRowid), nowIso);

    const sixDaysAgo = new Date(currentTime.getTime() - 6 * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(
      `UPDATE user_luck
       SET accumulated_active_seconds = 900, last_access_at = ?, last_heartbeat_at = ?
       WHERE user_id = ?`,
    ).run(sixDaysAgo, sixDaysAgo, userId);

    const result = engagement.heartbeat(userId);
    expect(result.accumulatedActiveSeconds).toBe(0);
    expect(result.luckFactor).toBe(0);

    const pity = db
      .prepare('SELECT pity_count FROM user_prices WHERE user_id = ?')
      .get(userId) as { pity_count: number };
    expect(pity.pity_count).toBe(0);
  });
});

describe('Heartbeat API endpoint', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    testContext = createTestContext();
    app = createApp(testContext.context);
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('requires auth and returns a luck summary for authenticated users', async () => {
    const unauthorized = await request(app).post('/api/engagement/heartbeat');
    expect(unauthorized.status).toBe(401);

    const registered = await request(app).post('/api/auth/register').send({
      username: 'engaged',
      email: 'engaged@example.com',
      password: 'Password123!',
      role: 'CUSTOMER',
    });
    const token = registered.body.token as string;

    const heartbeat = await request(app)
      .post('/api/engagement/heartbeat')
      .set('Authorization', `Bearer ${token}`);
    expect(heartbeat.status).toBe(200);
    expect(heartbeat.body).toEqual({
      accumulatedActiveSeconds: expect.any(Number),
      luckFactor: expect.any(Number),
      lastAccessAt: expect.any(String),
    });

    const row = testContext.context.db
      .prepare('SELECT * FROM user_luck WHERE user_id = ?')
      .get(registered.body.user.id) as { last_access_at: string };
    expect(row.last_access_at).toBe(heartbeat.body.lastAccessAt);

    const users = testContext.context.db
      .prepare('SELECT id FROM users WHERE id = ?')
      .all(registered.body.user.id) as UserIdRow[];
    expect(users).toHaveLength(1);
  });
});
