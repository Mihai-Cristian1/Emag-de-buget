import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { StorageError } from '../src/storage/StorageService';
import { createTestContext, type TestContext } from './helpers';

const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

describe('LocalStorageAdapter', () => {
  let testContext: TestContext;

  beforeEach(() => {
    testContext = createTestContext();
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('saves and deletes an allowed image', async () => {
    const { storage } = testContext.context;
    const stored = await storage.saveImage(
      { buffer: pngBytes, mimetype: 'image/png' },
      'covers',
    );

    expect(stored.url).toMatch(/^\/uploads\/covers\/.+\.png$/);
    expect(stored.relativePath).toMatch(/^covers\/.+\.png$/);
    expect(stored.mimeType).toBe('image/png');
    expect(stored.size).toBe(pngBytes.length);

    const diskPath = path.join(testContext.context.config.uploadDir, stored.relativePath);
    expect(fs.existsSync(diskPath)).toBe(true);

    await storage.deleteByUrl(stored.url);
    expect(fs.existsSync(diskPath)).toBe(false);
  });

  it('rejects unsupported MIME types and oversized files', async () => {
    const { storage, config } = testContext.context;

    await expect(
      storage.saveImage({ buffer: pngBytes, mimetype: 'image/gif' }, 'logos'),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_MEDIA_TYPE' });

    const tooLarge = Buffer.alloc(config.maxUploadBytes + 1);
    await expect(
      storage.saveImage({ buffer: tooLarge, mimetype: 'image/jpeg' }, 'covers'),
    ).rejects.toBeInstanceOf(StorageError);
  });

  it('rejects path traversal when deleting by URL', async () => {
    const { storage, config } = testContext.context;
    const secretPath = path.join(testContext.tempDir, 'secret.txt');
    fs.writeFileSync(secretPath, 'keep me');

    await expect(storage.deleteByUrl('/uploads/..%2Fsecret.txt')).rejects.toMatchObject({
      code: 'INVALID_PATH',
    });
    await expect(storage.deleteByUrl('/somewhere/else.png')).rejects.toMatchObject({
      code: 'INVALID_PATH',
    });

    expect(fs.existsSync(secretPath)).toBe(true);
    expect(config.uploadDir).toBeTruthy();
  });
});
