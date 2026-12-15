import fs from 'node:fs';
import { loadConfig, type AppConfig } from './config/env';
import { openDatabase, type Db } from './db/connection';
import { runMigrations } from './db/migrate';
import { LocalStorageAdapter } from './storage/LocalStorageAdapter';
import type { StorageService } from './storage/StorageService';
import { OutboxMailService } from './mail/OutboxMailService';
import type { MailService } from './mail/MailService';

export interface AppContext {
  config: AppConfig;
  db: Db;
  storage: StorageService;
  mail: MailService;
}

export function createContext(overrides: Partial<AppConfig> = {}): AppContext {
  const config = loadConfig(overrides);
  const db = openDatabase(config.databasePath);
  runMigrations(db);
  fs.mkdirSync(config.uploadDir, { recursive: true });

  const storage = new LocalStorageAdapter({
    uploadDir: config.uploadDir,
    maxBytes: config.maxUploadBytes,
  });
  const mail = new OutboxMailService({
    db,
    outboxDir: config.mailOutboxDir,
  });

  return { config, db, storage, mail };
}

export function closeContext(context: AppContext): void {
  context.db.close();
}
