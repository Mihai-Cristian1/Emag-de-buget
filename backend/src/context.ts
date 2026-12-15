import fs from 'node:fs';
import { loadConfig, type AppConfig } from './config/env';
import { openDatabase, type Db } from './db/connection';
import { runMigrations } from './db/migrate';
import { LocalStorageAdapter } from './storage/LocalStorageAdapter';
import type { StorageService } from './storage/StorageService';
import { OutboxMailService } from './mail/OutboxMailService';
import type { MailService } from './mail/MailService';
import { AuthService } from './services/authService';
import { EngagementService } from './services/engagementService';
import { ShopService } from './services/shopService';
import { ListingService } from './services/listingService';

export interface AppContext {
  config: AppConfig;
  db: Db;
  storage: StorageService;
  mail: MailService;
  authService: AuthService;
  engagementService: EngagementService;
  shopService: ShopService;
  listingService: ListingService;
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
  const authService = new AuthService({
    db,
    mail,
    config,
    bcryptRounds: config.nodeEnv === 'test' ? 4 : 10,
  });
  const engagementService = new EngagementService({ db });
  const shopService = new ShopService({ db, storage });
  const listingService = new ListingService({ db, storage });

  return {
    config,
    db,
    storage,
    mail,
    authService,
    engagementService,
    shopService,
    listingService,
  };
}

export function closeContext(context: AppContext): void {
  context.db.close();
}
