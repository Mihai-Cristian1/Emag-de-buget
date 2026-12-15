import express from 'express';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import {
  createRequireAuth,
  requireApprovedVendor,
  requireRole,
} from '../src/middlewares/auth';
import { errorHandler } from '../src/middlewares/errorHandler';
import { createTestContext, type TestContext } from './helpers';

describe('Authentication and role authorization', () => {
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
    overrides: Partial<{ username: string; email: string; password: string; role: string }> = {},
  ) {
    return request(app)
      .post('/api/auth/register')
      .send({
        username: 'player_one',
        email: 'player@example.com',
        password: 'Password123!',
        role: 'CUSTOMER',
        ...overrides,
      });
  }

  it('registers a customer, returns a token, sends welcome email, and exposes /me', async () => {
    const response = await register();

    expect(response.status).toBe(201);
    expect(response.body.token).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({
      username: 'player_one',
      email: 'player@example.com',
      role: 'CUSTOMER',
      approvalStatus: 'APPROVED',
      isActive: true,
    });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.user.password_hash).toBeUndefined();

    const emails = testContext.context.mail.list();
    expect(emails).toHaveLength(1);
    expect(emails[0]?.template).toBe('welcome');
    expect(emails[0]?.toEmail).toBe('player@example.com');

    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${response.body.token}`);
    expect(me.status).toBe(200);
    expect(me.body.user.id).toBe(response.body.user.id);
    expect(me.body.luck).toMatchObject({
      accumulatedActiveSeconds: 0,
      luckFactor: 0,
    });
    expect(typeof me.body.luck.lastAccessAt).toBe('string');
  });

  it('registers a vendor as PENDING and sends the vendor-pending email', async () => {
    const response = await register({
      username: 'vendor_one',
      email: 'vendor@example.com',
      role: 'VENDOR',
    });

    expect(response.status).toBe(201);
    expect(response.body.user.role).toBe('VENDOR');
    expect(response.body.user.approvalStatus).toBe('PENDING');
    expect(testContext.context.mail.list()[0]?.template).toBe('vendor_pending');
  });

  it('rejects invalid registration payloads including self-registering as admin', async () => {
    const adminAttempt = await register({ role: 'ADMIN', email: 'admin@example.com' });
    expect(adminAttempt.status).toBe(400);
    expect(adminAttempt.body.error.code).toBe('VALIDATION_ERROR');

    const badPassword = await register({ password: 'short', email: 'short@example.com' });
    expect(badPassword.status).toBe(400);

    const badEmail = await register({ email: 'not-an-email' });
    expect(badEmail.status).toBe(400);
  });

  it('rejects duplicate email and duplicate username with 409', async () => {
    await register();

    const duplicateEmail = await register({
      username: 'another_user',
      email: 'PLAYER@example.com',
    });
    expect(duplicateEmail.status).toBe(409);
    expect(duplicateEmail.body.error.code).toBe('EMAIL_TAKEN');

    const duplicateUsername = await register({
      username: 'PLAYER_ONE',
      email: 'another@example.com',
    });
    expect(duplicateUsername.status).toBe(409);
    expect(duplicateUsername.body.error.code).toBe('USERNAME_TAKEN');
  });

  it('logs in with email or username and rejects bad credentials', async () => {
    await register();

    const byUsername = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'player_one', password: 'Password123!' });
    expect(byUsername.status).toBe(200);
    expect(byUsername.body.token).toEqual(expect.any(String));

    const byEmail = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'PLAYER@example.com', password: 'Password123!' });
    expect(byEmail.status).toBe(200);

    const wrongPassword = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'player_one', password: 'WrongPassword123!' });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('blocks inactive and rejected accounts from logging in', async () => {
    const registered = await register();
    const userId = registered.body.user.id;

    testContext.context.db
      .prepare('UPDATE users SET is_active = 0 WHERE id = ?')
      .run(userId);
    const inactiveLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'player_one', password: 'Password123!' });
    expect(inactiveLogin.status).toBe(403);
    expect(inactiveLogin.body.error.code).toBe('ACCOUNT_DISABLED');

    testContext.context.db
      .prepare(`UPDATE users SET is_active = 1, approval_status = 'REJECTED' WHERE id = ?`)
      .run(userId);
    const rejectedLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'player_one', password: 'Password123!' });
    expect(rejectedLogin.status).toBe(403);
    expect(rejectedLogin.body.error.code).toBe('ACCOUNT_REJECTED');
  });

  it('enforces authentication, roles, and vendor approval on protected middleware', async () => {
    const mini = express();
    mini.use(express.json());
    const requireAuth = createRequireAuth(testContext.context.authService);
    mini.get('/protected', requireAuth, (req, res) => {
      res.json({ userId: req.user?.id });
    });
    mini.get(
      '/vendor-only',
      requireAuth,
      requireApprovedVendor,
      (_req, res) => {
        res.json({ ok: true });
      },
    );
    mini.get('/admin-only', requireAuth, requireRole('ADMIN'), (_req, res) => {
      res.json({ ok: true });
    });
    mini.use(errorHandler);

    const missingToken = await request(mini).get('/protected');
    expect(missingToken.status).toBe(401);

    const badToken = await request(mini)
      .get('/protected')
      .set('Authorization', 'Bearer not-a-token');
    expect(badToken.status).toBe(401);

    const customer = await register();
    const customerProtected = await request(mini)
      .get('/protected')
      .set('Authorization', `Bearer ${customer.body.token}`);
    expect(customerProtected.status).toBe(200);
    expect(customerProtected.body.userId).toBe(customer.body.user.id);

    const customerVendorRoute = await request(mini)
      .get('/vendor-only')
      .set('Authorization', `Bearer ${customer.body.token}`);
    expect(customerVendorRoute.status).toBe(403);

    const pendingVendor = await register({
      username: 'pending_vendor',
      email: 'pending@example.com',
      role: 'VENDOR',
    });
    const pendingVendorRoute = await request(mini)
      .get('/vendor-only')
      .set('Authorization', `Bearer ${pendingVendor.body.token}`);
    expect(pendingVendorRoute.status).toBe(403);
    expect(pendingVendorRoute.body.error.code).toBe('VENDOR_NOT_APPROVED');

    testContext.context.db
      .prepare(`UPDATE users SET approval_status = 'APPROVED' WHERE id = ?`)
      .run(pendingVendor.body.user.id);
    const approvedVendorRoute = await request(mini)
      .get('/vendor-only')
      .set('Authorization', `Bearer ${pendingVendor.body.token}`);
    expect(approvedVendorRoute.status).toBe(200);

    const customerAdminRoute = await request(mini)
      .get('/admin-only')
      .set('Authorization', `Bearer ${customer.body.token}`);
    expect(customerAdminRoute.status).toBe(403);

    seedAdmin(testContext.context.db, { bcryptRounds: 4 });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin', password: 'Admin123!' });
    const adminRoute = await request(mini)
      .get('/admin-only')
      .set('Authorization', `Bearer ${adminLogin.body.token}`);
    expect(adminRoute.status).toBe(200);
  });
});
