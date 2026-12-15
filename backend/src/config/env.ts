import path from 'node:path';
import dotenv from 'dotenv';

const BACKEND_ROOT = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(BACKEND_ROOT, '.env'), quiet: true });

export interface AppConfig {
  port: number;
  host: string;
  nodeEnv: string;
  frontendOrigin: string;
  databasePath: string;
  uploadDir: string;
  mailOutboxDir: string;
  jwtSecret: string;
  enableDevMailbox: boolean;
  orderDeliveryDelaySeconds: number;
  maxUploadBytes: number;
}

function resolveFromBackendRoot(input: string): string {
  return path.isAbsolute(input) ? input : path.resolve(BACKEND_ROOT, input);
}

function readInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') {
    return fallback;
  }
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
}

function readBool(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined) {
    return fallback;
  }
  return raw.toLowerCase() !== 'false' && raw !== '0';
}

export function loadConfig(overrides: Partial<AppConfig> = {}): AppConfig {
  const base: AppConfig = {
    port: readInt('PORT', 3000),
    host: process.env['HOST'] ?? '127.0.0.1',
    nodeEnv: process.env['NODE_ENV'] ?? 'development',
    frontendOrigin: process.env['FRONTEND_ORIGIN'] ?? 'http://localhost:4200',
    databasePath: resolveFromBackendRoot(process.env['DATABASE_PATH'] ?? 'data/app.db'),
    uploadDir: resolveFromBackendRoot(process.env['UPLOAD_DIR'] ?? 'uploads'),
    mailOutboxDir: resolveFromBackendRoot(process.env['MAIL_OUTBOX_DIR'] ?? 'mail-outbox'),
    jwtSecret: process.env['JWT_SECRET'] ?? 'local-dev-secret-change-me',
    enableDevMailbox: readBool('ENABLE_DEV_MAILBOX', true),
    orderDeliveryDelaySeconds: readInt('ORDER_DELIVERY_DELAY_SECONDS', 60),
    maxUploadBytes: readInt('MAX_UPLOAD_BYTES', 2 * 1024 * 1024),
  };

  const merged: AppConfig = { ...base, ...overrides };

  return {
    ...merged,
    databasePath: resolveFromBackendRoot(merged.databasePath),
    uploadDir: resolveFromBackendRoot(merged.uploadDir),
    mailOutboxDir: resolveFromBackendRoot(merged.mailOutboxDir),
  };
}
