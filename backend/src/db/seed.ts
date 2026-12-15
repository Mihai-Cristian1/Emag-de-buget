import bcrypt from 'bcryptjs';
import { loadConfig } from '../config/env';
import { closeContext, createContext } from '../context';
import { LuckRepository } from '../repositories/luckRepository';
import { UserRepository, toUserDTO } from '../repositories/userRepository';
import type { Db } from './connection';
import type { UserDTO } from '../types/domain';

export interface SeedAdminOptions {
  username?: string;
  email?: string;
  password?: string;
  bcryptRounds?: number;
  now?: () => Date;
}

export interface SeedAdminResult {
  created: boolean;
  user: UserDTO;
}

export const DEFAULT_ADMIN_USERNAME = 'admin';
export const DEFAULT_ADMIN_EMAIL = 'admin@onestopshop.local';
export const DEFAULT_ADMIN_PASSWORD = 'Admin123!';

export function seedAdmin(db: Db, options: SeedAdminOptions = {}): SeedAdminResult {
  const username = (options.username ?? process.env['SEED_ADMIN_USERNAME'] ?? DEFAULT_ADMIN_USERNAME).trim();
  const email = (
    options.email ??
    process.env['SEED_ADMIN_EMAIL'] ??
    DEFAULT_ADMIN_EMAIL
  )
    .trim()
    .toLowerCase();
  const password =
    options.password ?? process.env['SEED_ADMIN_PASSWORD'] ?? DEFAULT_ADMIN_PASSWORD;

  const users = new UserRepository(db);
  const luck = new LuckRepository(db);
  const existingRecord =
    users.findRecordByEmail(email) ?? users.findRecordByUsername(username);

  if (existingRecord) {
    return { created: false, user: toUserDTO(existingRecord) };
  }

  const nowIso = (options.now ?? (() => new Date()))().toISOString();
  const passwordHash = bcrypt.hashSync(password, options.bcryptRounds ?? 10);

  const createAdmin = db.transaction((): UserDTO => {
    const user = users.create({
      username,
      email,
      passwordHash,
      role: 'ADMIN',
      approvalStatus: 'APPROVED',
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    luck.create(user.id, nowIso);
    return user;
  });

  return { created: true, user: createAdmin() };
}

if (require.main === module) {
  const config = loadConfig();
  const context = createContext(config);
  try {
    const result = seedAdmin(context.db);
    if (result.created) {
      console.log(`[seed] admin created: ${result.user.username} <${result.user.email}>`);
    } else {
      console.log(`[seed] admin already exists: ${result.user.username} <${result.user.email}>`);
    }
  } finally {
    closeContext(context);
  }
}
