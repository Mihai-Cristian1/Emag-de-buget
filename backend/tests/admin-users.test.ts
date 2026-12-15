import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import { createTestContext, type TestContext } from './helpers';

describe('Admin account management', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;
  let adminToken: string;
  let adminUserId: number;

  beforeEach(async () => {
    testContext = createTestContext();
    app = createApp(testContext.context);
    const seeded = seedAdmin(testContext.context.db, {
      username: 'admin_users',
      email: 'admin_users@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    });
    adminUserId = seeded.user.id;
    const login = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin_users', password: 'AdminPass123!' });
    adminToken = login.body.token as string;
  });

  afterEach(() => {
    testContext.cleanup();
  });

  async function registerUser(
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

  it('lists accounts with luck summaries and no password hashes', async () => {
    const customer = await registerUser('account_customer', 'ac@example.com', 'CUSTOMER');
    const unauthorized = await request(app).get('/api/admin/users');
    expect(unauthorized.status).toBe(401);
    const forbidden = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(forbidden.status).toBe(403);

    const list = await request(app)
      .get('/api/admin/users')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(list.status).toBe(200);
    expect(list.body.users).toHaveLength(2);
    for (const user of list.body.users) {
      expect(user.password_hash).toBeUndefined();
      expect(user.passwordHash).toBeUndefined();
      expect(user.luck).toMatchObject({
        accumulatedActiveSeconds: expect.any(Number),
        luckFactor: expect.any(Number),
        lastAccessAt: expect.any(String),
      });
    }
  });

  it('approves and rejects vendors, enforces vendor access, and emits user:updated', async () => {
    const vendor = await registerUser('approval_vendor', 'approval@example.com', 'VENDOR');
    const events: Array<Record<string, unknown>> = [];
    const unsubscribe = testContext.context.realtimeBus.onUserUpdated((event) =>
      events.push(event as unknown as Record<string, unknown>),
    );

    const pendingAccess = await request(app)
      .get('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(pendingAccess.status).toBe(403);

    const approved = await request(app)
      .patch(`/api/admin/users/${vendor.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED' });
    expect(approved.status).toBe(200);
    expect(approved.body.user.approvalStatus).toBe('APPROVED');

    const approvedAccess = await request(app)
      .get('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(approvedAccess.status).toBe(200);

    const rejected = await request(app)
      .patch(`/api/admin/users/${vendor.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'REJECTED' });
    expect(rejected.status).toBe(200);
    const rejectedAccess = await request(app)
      .get('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(rejectedAccess.status).toBe(403);
    expect(rejectedAccess.body.error.code).toBe('ACCOUNT_REJECTED');

    unsubscribe();
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: vendor.userId, approvalStatus: 'APPROVED' }),
        expect.objectContaining({ userId: vendor.userId, approvalStatus: 'REJECTED' }),
      ]),
    );
  });

  it('edits account details, validates uniqueness, and restricts approval changes to vendors', async () => {
    const customer = await registerUser('edit_customer', 'edit@example.com', 'CUSTOMER');
    const other = await registerUser('other_customer', 'other@example.com', 'CUSTOMER');

    const edited = await request(app)
      .patch(`/api/admin/users/${customer.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ username: 'renamed_customer', email: 'renamed@example.com', isActive: false });
    expect(edited.status).toBe(200);
    expect(edited.body.user).toMatchObject({
      username: 'renamed_customer',
      email: 'renamed@example.com',
      isActive: false,
    });

    const inactiveLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'renamed_customer', password: 'Password123!' });
    expect(inactiveLogin.status).toBe(403);
    expect(inactiveLogin.body.error.code).toBe('ACCOUNT_DISABLED');

    const duplicate = await request(app)
      .patch(`/api/admin/users/${other.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ username: 'renamed_customer' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('USERNAME_TAKEN');

    const approvalOnCustomer = await request(app)
      .patch(`/api/admin/users/${customer.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ approvalStatus: 'APPROVED' });
    expect(approvalOnCustomer.status).toBe(400);
    expect(approvalOnCustomer.body.error.code).toBe('INVALID_APPROVAL_CHANGE');

    const invalidBody = await request(app)
      .patch(`/api/admin/users/${customer.userId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(invalidBody.status).toBe(400);
  });

  it('prevents deleting admins or deactivating self, and deletes regular users', async () => {
    const customer = await registerUser('delete_me', 'delete@example.com', 'CUSTOMER');
    const secondAdmin = seedAdmin(testContext.context.db, {
      username: 'second_admin',
      email: 'second_admin@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    });

    const selfDeactivate = await request(app)
      .patch(`/api/admin/users/${adminUserId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(selfDeactivate.status).toBe(409);
    expect(selfDeactivate.body.error.code).toBe('SELF_ACTION_NOT_ALLOWED');

    const deleteSelf = await request(app)
      .delete(`/api/admin/users/${adminUserId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteSelf.status).toBe(409);
    expect(deleteSelf.body.error.code).toBe('ADMIN_DELETE_NOT_ALLOWED');

    const deleteOtherAdmin = await request(app)
      .delete(`/api/admin/users/${secondAdmin.user.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleteOtherAdmin.status).toBe(409);

    const events: Array<Record<string, unknown>> = [];
    const unsubscribe = testContext.context.realtimeBus.onUserUpdated((event) =>
      events.push(event as unknown as Record<string, unknown>),
    );
    const deleted = await request(app)
      .delete(`/api/admin/users/${customer.userId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    unsubscribe();
    expect(deleted.status).toBe(204);
    expect(events).toEqual([
      { userId: customer.userId, deleted: true, role: 'CUSTOMER' },
    ]);

    const missing = await request(app)
      .delete(`/api/admin/users/${customer.userId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(missing.status).toBe(404);
  });
});
