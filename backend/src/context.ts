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
import { PricingService } from './services/pricingService';
import { CartService } from './services/cartService';
import { OrderService } from './services/orderService';
import { AdminService } from './services/adminService';
import { RealtimeBus } from './realtime/realtimeBus';

export interface AppContext {
  config: AppConfig;
  db: Db;
  storage: StorageService;
  mail: MailService;
  authService: AuthService;
  engagementService: EngagementService;
  pricingService: PricingService;
  shopService: ShopService;
  listingService: ListingService;
  cartService: CartService;
  orderService: OrderService;
  adminService: AdminService;
  realtimeBus: RealtimeBus;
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
  const pricingService = new PricingService({ db, engagementService });
  const realtimeBus = new RealtimeBus();
  const shopService = new ShopService({ db, storage, pricingService, realtimeBus });
  const listingService = new ListingService({
    db,
    storage,
    pricingService,
    realtimeBus,
  });
  const cartService = new CartService({ db, pricingService });
  const orderService = new OrderService({
    db,
    engagementService,
    mailService: mail,
    realtimeBus,
    deliveryDelaySeconds: config.orderDeliveryDelaySeconds,
  });
  const adminService = new AdminService({ db, realtimeBus });

  return {
    config,
    db,
    storage,
    mail,
    authService,
    engagementService,
    pricingService,
    shopService,
    listingService,
    cartService,
    orderService,
    adminService,
    realtimeBus,
  };
}

export function closeContext(context: AppContext): void {
  context.db.close();
}
