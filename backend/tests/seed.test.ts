import request from 'supertest';
import bcrypt from 'bcryptjs';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import { createTestContext, type TestContext } from './helpers';

describe('Admin seed script', () => {
  let testContext: TestContext;

  beforeEach(() => {
    testContext = createTestContext();
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('creates an approved admin with luck state and can be logged into', async () => {
    const result = seedAdmin(testContext.context.db, {
      username: 'root_admin',
      email: 'root@example.com',
      password: 'RootPass123!',
      bcryptRounds: 4,
    });

    expect(result.created).toBe(true);
    expect(result.user).toMatchObject({
      username: 'root_admin',
      email: 'root@example.com',
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
      isActive: true,
    });

    const row = testContext.context.db
      .prepare('SELECT password_hash FROM users WHERE id = ?')
      .get(result.user.id) as { password_hash: string };
    expect(row.password_hash).not.toBe('RootPass123!');
    expect(bcrypt.compareSync('RootPass123!', row.password_hash)).toBe(true);

    const luck = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM user_luck WHERE user_id = ?')
      .get(result.user.id) as { count: number };
    expect(luck.count).toBe(1);

    const app = createApp(testContext.context);
    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'root_admin', password: 'RootPass123!' });
    expect(login.status).toBe(200);
    expect(login.body.user.role).toBe('ADMIN');
  });

  it('is idempotent when run more than once', () => {
    const options = {
      username: 'admin',
      email: 'admin@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    };
    const first = seedAdmin(testContext.context.db, options);
    const second = seedAdmin(testContext.context.db, options);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.user.id).toBe(first.user.id);

    const count = testContext.context.db
      .prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN'`)
      .get() as { count: number };
    expect(count.count).toBe(1);
  });
});
