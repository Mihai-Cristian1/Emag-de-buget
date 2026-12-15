import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { seedAdmin } from '../src/db/seed';
import { createTestContext, type TestContext } from './helpers';

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const jpgBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

describe('Shops, listings, catalog, and media storage', () => {
  let testContext: TestContext;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    testContext = createTestContext();
    app = createApp(testContext.context);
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

  async function registerApprovedVendor(
    username: string,
    email: string,
  ): Promise<{ token: string; userId: number }> {
    const vendor = await registerUser(username, email, 'VENDOR');
    testContext.context.db
      .prepare(`UPDATE users SET approval_status = 'APPROVED' WHERE id = ?`)
      .run(vendor.userId);
    return vendor;
  }

  async function createShop(
    token: string,
    name = 'Pixel Keys',
    description = 'Keys for every platform',
  ) {
    const response = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${token}`)
      .send({ name, description });
    expect(response.status).toBe(201);
    return response.body.shop as { id: number; name: string; logoUrl: string | null };
  }

  async function createListing(
    token: string,
    overrides: Record<string, unknown> = {},
  ) {
    const response = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Stellar Odyssey',
        platform: 'STEAM',
        description: 'A space adventure key.',
        basePriceCents: 2999,
        stock: 10,
        ...overrides,
      });
    expect(response.status).toBe(201);
    return response.body.listing as {
      id: number;
      title: string;
      stock: number;
      coverImageUrl: string | null;
      basePriceCents: number;
    };
  }

  function absoluteUploadPath(url: string): string {
    return path.join(
      testContext.context.config.uploadDir,
      url.replace(/^\/uploads\//, ''),
    );
  }

  it('enforces vendor role and approval status on vendor routes', async () => {
    const customer = await registerUser('customer1', 'customer1@example.com', 'CUSTOMER');
    const pendingVendor = await registerUser('vendor_pending', 'vp@example.com', 'VENDOR');

    const customerShop = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${customer.token}`)
      .send({ name: 'Not Allowed' });
    expect(customerShop.status).toBe(403);

    const pendingShop = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${pendingVendor.token}`)
      .send({ name: 'Pending Shop' });
    expect(pendingShop.status).toBe(403);
    expect(pendingShop.body.error.code).toBe('VENDOR_NOT_APPROVED');

    const unauthenticated = await request(app).get('/api/vendor/shop');
    expect(unauthenticated.status).toBe(401);
  });

  it('lets an approved vendor create, read, update own shop and enforces one shop per vendor', async () => {
    const vendor = await registerApprovedVendor('vendor1', 'vendor1@example.com');

    const empty = await request(app)
      .get('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(empty.status).toBe(200);
    expect(empty.body.shop).toBeNull();

    const created = await createShop(vendor.token);
    expect(created.name).toBe('Pixel Keys');

    const duplicate = await request(app)
      .post('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: 'Second Shop' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('SHOP_ALREADY_EXISTS');

    const updated = await request(app)
      .patch('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: 'Pixel Keys Deluxe', description: 'Updated description' });
    expect(updated.status).toBe(200);
    expect(updated.body.shop).toMatchObject({
      name: 'Pixel Keys Deluxe',
      description: 'Updated description',
    });

    const invalid = await request(app)
      .patch('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ name: 'x' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('uploads, serves, replaces, and validates shop logos', async () => {
    const vendor = await registerApprovedVendor('logo_vendor', 'logo@example.com');
    await createShop(vendor.token);

    const missing = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('FILE_REQUIRED');

    const uploaded = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', pngBytes, { filename: 'logo.png', contentType: 'image/png' });
    expect(uploaded.status).toBe(200);
    const firstUrl = uploaded.body.shop.logoUrl as string;
    expect(firstUrl).toMatch(/^\/uploads\/logos\/.+\.png$/);
    expect(fs.existsSync(absoluteUploadPath(firstUrl))).toBe(true);

    const served = await request(app).get(firstUrl);
    expect(served.status).toBe(200);

    const replaced = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', jpgBytes, { filename: 'logo.jpg', contentType: 'image/jpeg' });
    expect(replaced.status).toBe(200);
    const secondUrl = replaced.body.shop.logoUrl as string;
    expect(secondUrl).not.toBe(firstUrl);
    expect(fs.existsSync(absoluteUploadPath(firstUrl))).toBe(false);
    expect(fs.existsSync(absoluteUploadPath(secondUrl))).toBe(true);

    const badType = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', Buffer.from('GIF89a'), { filename: 'bad.gif', contentType: 'image/gif' });
    expect(badType.status).toBe(400);
    expect(badType.body.error.code).toBe('UNSUPPORTED_MEDIA_TYPE');

    const tooLarge = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach(
        'file',
        Buffer.alloc(testContext.context.config.maxUploadBytes + 1),
        { filename: 'huge.png', contentType: 'image/png' },
      );
    expect(tooLarge.status).toBe(400);
    expect(tooLarge.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('manages vendor listings with validation, ownership checks, covers, and deletion', async () => {
    const vendor = await registerApprovedVendor('listing_vendor', 'lv@example.com');
    const otherVendor = await registerApprovedVendor('other_vendor', 'ov@example.com');

    const noShop = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        title: 'No Shop Game',
        platform: 'STEAM',
        description: '',
        basePriceCents: 1000,
        stock: 1,
      });
    expect(noShop.status).toBe(409);
    expect(noShop.body.error.code).toBe('SHOP_REQUIRED');

    await createShop(vendor.token, 'Shop A');
    await createShop(otherVendor.token, 'Shop B');

    const invalid = await request(app)
      .post('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({
        title: 'Bad Price',
        platform: 'STEAM',
        basePriceCents: 0,
        stock: 1,
      });
    expect(invalid.status).toBe(400);

    const listing = await createListing(vendor.token);
    expect(listing.title).toBe('Stellar Odyssey');

    const ownList = await request(app)
      .get('/api/vendor/listings')
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(ownList.status).toBe(200);
    expect(ownList.body.listings).toHaveLength(1);

    const updated = await request(app)
      .patch(`/api/vendor/listings/${listing.id}`)
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ basePriceCents: 3499, stock: 7, isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.listing).toMatchObject({
      basePriceCents: 3499,
      stock: 7,
      isActive: false,
    });

    const otherPatch = await request(app)
      .patch(`/api/vendor/listings/${listing.id}`)
      .set('Authorization', `Bearer ${otherVendor.token}`)
      .send({ title: 'Hijacked' });
    expect(otherPatch.status).toBe(403);
    expect(otherPatch.body.error.code).toBe('FORBIDDEN');

    const otherDelete = await request(app)
      .delete(`/api/vendor/listings/${listing.id}`)
      .set('Authorization', `Bearer ${otherVendor.token}`);
    expect(otherDelete.status).toBe(403);

    const cover = await request(app)
      .post(`/api/vendor/listings/${listing.id}/cover`)
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', pngBytes, { filename: 'cover.png', contentType: 'image/png' });
    expect(cover.status).toBe(200);
    const coverUrl = cover.body.listing.coverImageUrl as string;
    expect(coverUrl).toMatch(/^\/uploads\/covers\/.+\.png$/);
    expect(fs.existsSync(absoluteUploadPath(coverUrl))).toBe(true);

    const deleted = await request(app)
      .delete(`/api/vendor/listings/${listing.id}`)
      .set('Authorization', `Bearer ${vendor.token}`);
    expect(deleted.status).toBe(204);
    expect(fs.existsSync(absoluteUploadPath(coverUrl))).toBe(false);

    const missingListing = await request(app)
      .patch(`/api/vendor/listings/${listing.id}`)
      .set('Authorization', `Bearer ${vendor.token}`)
      .send({ stock: 2 });
    expect(missingListing.status).toBe(404);
  });

  it('serves catalog shops and listings with search, platform, shop filters and visibility rules', async () => {
    const vendorA = await registerApprovedVendor('vendor_a', 'va@example.com');
    const vendorB = await registerApprovedVendor('vendor_b', 'vb@example.com');
    const customer = await registerUser('catalog_customer', 'cc@example.com', 'CUSTOMER');

    const shopA = await createShop(vendorA.token, 'Alpha Store');
    const shopB = await createShop(vendorB.token, 'Beta Store');

    const steamGame = await createListing(vendorA.token, {
      title: 'Stellar Odyssey',
      platform: 'STEAM',
      stock: 5,
    });
    const epicGame = await createListing(vendorA.token, {
      title: 'Epic Quest',
      platform: 'EPIC',
      stock: 3,
    });
    await createListing(vendorA.token, {
      title: 'Hidden Steam Game',
      platform: 'STEAM',
      stock: 2,
      isActive: false,
    });
    await createListing(vendorB.token, {
      title: 'Another Steam Game',
      platform: 'STEAM',
      stock: 4,
    });

    const unauthorized = await request(app).get('/api/listings');
    expect(unauthorized.status).toBe(401);

    const all = await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(all.status).toBe(200);
    expect(all.body.listings).toHaveLength(3);
    for (const listing of all.body.listings) {
      expect(listing.shop).toMatchObject({ name: expect.any(String) });
      expect(listing.isActive).toBe(true);
    }

    const searched = await request(app)
      .get('/api/listings?search=stellar')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(searched.status).toBe(200);
    expect(searched.body.listings).toHaveLength(1);
    expect(searched.body.listings[0].id).toBe(steamGame.id);

    const epic = await request(app)
      .get('/api/listings?platform=EPIC')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(epic.body.listings).toHaveLength(1);
    expect(epic.body.listings[0].id).toBe(epicGame.id);

    const byShop = await request(app)
      .get(`/api/listings?shopId=${shopB.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(byShop.body.listings).toHaveLength(1);
    expect(byShop.body.listings[0].shop.id).toBe(shopB.id);

    const invalidFilter = await request(app)
      .get('/api/listings?platform=NOT_A_PLATFORM')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(invalidFilter.status).toBe(400);

    const shops = await request(app)
      .get('/api/shops')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(shops.status).toBe(200);
    expect(shops.body.shops.map((shop: { id: number }) => shop.id)).toEqual([
      shopA.id,
      shopB.id,
    ]);

    const shopDetail = await request(app)
      .get(`/api/shops/${shopA.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(shopDetail.status).toBe(200);
    expect(shopDetail.body.shop.id).toBe(shopA.id);
    expect(shopDetail.body.listings).toHaveLength(2);

    const listingDetail = await request(app)
      .get(`/api/listings/${steamGame.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(listingDetail.status).toBe(200);
    expect(listingDetail.body.listing.shop.name).toBe('Alpha Store');

    await request(app)
      .patch('/api/vendor/shop')
      .set('Authorization', `Bearer ${vendorB.token}`)
      .send({ isActive: false });

    const afterHide = await request(app)
      .get('/api/listings')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(afterHide.body.listings).toHaveLength(2);
    expect(
      afterHide.body.listings.every((item: { shop: { id: number } }) => item.shop.id === shopA.id),
    ).toBe(true);

    const hiddenShop = await request(app)
      .get(`/api/shops/${shopB.id}`)
      .set('Authorization', `Bearer ${customer.token}`);
    expect(hiddenShop.status).toBe(404);
  });

  it('lets admins list, edit, and delete shops and cleans up images', async () => {
    const vendor = await registerApprovedVendor('admin_vendor', 'av@example.com');
    const customer = await registerUser('admin_test_customer', 'atc@example.com', 'CUSTOMER');
    const shop = await createShop(vendor.token, 'Admin Managed Shop');
    const listing = await createListing(vendor.token, { title: 'Admin Game' });

    const logo = await request(app)
      .post('/api/vendor/shop/logo')
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', pngBytes, { filename: 'logo.png', contentType: 'image/png' });
    const logoUrl = logo.body.shop.logoUrl as string;

    const cover = await request(app)
      .post(`/api/vendor/listings/${listing.id}/cover`)
      .set('Authorization', `Bearer ${vendor.token}`)
      .attach('file', pngBytes, { filename: 'cover.png', contentType: 'image/png' });
    const coverUrl = cover.body.listing.coverImageUrl as string;

    seedAdmin(testContext.context.db, {
      username: 'admin_test',
      email: 'admin_test@example.com',
      password: 'AdminPass123!',
      bcryptRounds: 4,
    });
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'admin_test', password: 'AdminPass123!' });
    const adminToken = adminLogin.body.token as string;

    const forbidden = await request(app)
      .get('/api/admin/shops')
      .set('Authorization', `Bearer ${customer.token}`);
    expect(forbidden.status).toBe(403);

    const allShops = await request(app)
      .get('/api/admin/shops')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(allShops.status).toBe(200);
    expect(allShops.body.shops).toHaveLength(1);
    expect(allShops.body.shops[0]).toMatchObject({
      id: shop.id,
      name: 'Admin Managed Shop',
      owner: {
        username: 'admin_vendor',
        email: 'av@example.com',
      },
    });

    const updated = await request(app)
      .patch(`/api/admin/shops/${shop.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Renamed Shop', isActive: false });
    expect(updated.status).toBe(200);
    expect(updated.body.shop).toMatchObject({
      name: 'Renamed Shop',
      isActive: false,
    });

    const deleted = await request(app)
      .delete(`/api/admin/shops/${shop.id}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(deleted.status).toBe(204);
    expect(fs.existsSync(absoluteUploadPath(logoUrl))).toBe(false);
    expect(fs.existsSync(absoluteUploadPath(coverUrl))).toBe(false);

    const listings = testContext.context.db
      .prepare('SELECT COUNT(*) AS count FROM listings')
      .get() as { count: number };
    expect(listings.count).toBe(0);
  });
});
