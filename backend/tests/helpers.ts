import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { closeContext, createContext, type AppContext } from '../src/context';
import type { AppConfig } from '../src/config/env';

export interface TestContext {
  context: AppContext;
  tempDir: string;
  cleanup: () => void;
}

export function createTestContext(overrides: Partial<AppConfig> = {}): TestContext {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'one-stop-shop-test-'));

  const context = createContext({
    port: 0,
    host: '127.0.0.1',
    nodeEnv: 'test',
    frontendOrigin: 'http://localhost:4200',
    databasePath: path.join(tempDir, 'data', 'test.db'),
    uploadDir: path.join(tempDir, 'uploads'),
    mailOutboxDir: path.join(tempDir, 'mail-outbox'),
    jwtSecret: 'test-secret',
    enableDevMailbox: true,
    orderDeliveryDelaySeconds: 60,
    maxUploadBytes: 2 * 1024 * 1024,
    ...overrides,
  });

  return {
    context,
    tempDir,
    cleanup: () => {
      try {
        closeContext(context);
      } finally {
        fs.rmSync(tempDir, { recursive: true, force: true });
      }
    },
  };
}
