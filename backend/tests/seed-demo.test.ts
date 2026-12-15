import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedDemoData } from '../src/db/seedDemo';
import { createTestContext, type TestContext } from './helpers';

describe('Demo seed script', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    testContext = createTestContext();
    app = createApp(testContext.context);
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('creates admin, vendors, pending vendor, customer, shops, listings, and images idempotently', async () => {
    const first = await seedDemoData(testContext.context, { bcryptRounds: 4 });
    expect(first.admin.role).toBe('ADMIN');
    expect(first.usersCreated).toBe(4);
    expect(first.shopsCreated).toBe(2);
    expect(first.listingsCreated).toBe(6);

    const second = await seedDemoData(testContext.context, { bcryptRounds: 4 });
    expect(second.usersCreated).toBe(0);
    expect(second.shopsCreated).toBe(0);
    expect(second.listingsCreated).toBe(0);

    const db = testContext.context.db;
    const counts = {
      users: (db.prepare('SELECT COUNT(*) AS count FROM users').get() as { count: number }).count,
      shops: (db.prepare('SELECT COUNT(*) AS count FROM shops').get() as { count: number }).count,
      listings: (db.prepare('SELECT COUNT(*) AS count FROM listings').get() as { count: number })
        .count,
    };
    expect(counts).toEqual({ users: 5, shops: 2, listings: 6 });

    const listingRows = db
      .prepare('SELECT cover_image_url FROM listings ORDER BY id')
      .all() as Array<{ cover_image_url: string }>;
    expect(listingRows.every((row) => row.cover_image_url?.startsWith('/uploads/covers/'))).toBe(
      true,
    );
    for (const row of listingRows) {
      const filePath = path.join(
        testContext.context.config.uploadDir,
        row.cover_image_url.replace(/^\/uploads\//, ''),
      );
      const file = fs.readFileSync(filePath);
      expect(file.subarray(0, 8)).toEqual(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
      );
    }

    const customerLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'demo_customer', password: 'Customer123!' });
    expect(customerLogin.status).toBe(200);
    expect(customerLogin.body.user.role).toBe('CUSTOMER');

    const vendorLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'pixel_haven', password: 'Vendor123!' });
    expect(vendorLogin.status).toBe(200);

    const pendingLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'pending_vendor', password: 'Vendor123!' });
    expect(pendingLogin.status).toBe(200);
    expect(pendingLogin.body.user.approvalStatus).toBe('PENDING');
  });
});
