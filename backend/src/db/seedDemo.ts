import bcrypt from 'bcryptjs';
import { deflateSync } from 'node:zlib';
import { loadConfig } from '../config/env';
import { closeContext, createContext, type AppContext } from '../context';
import { ListingRepository } from '../repositories/listingRepository';
import { LuckRepository } from '../repositories/luckRepository';
import { ShopRepository } from '../repositories/shopRepository';
import { UserRepository } from '../repositories/userRepository';
import type {
  ApprovalStatus,
  ListingDTO,
  Platform,
  Role,
  ShopDTO,
  UserDTO,
} from '../types/domain';
import { seedAdmin } from './seed';
import type { Db } from './connection';

export const DEMO_VENDOR_PASSWORD = 'Vendor123!';
export const DEMO_CUSTOMER_PASSWORD = 'Customer123!';

export interface SeedDemoOptions {
  bcryptRounds?: number;
  now?: () => Date;
}

export interface SeedDemoResult {
  admin: UserDTO;
  usersCreated: number;
  shopsCreated: number;
  listingsCreated: number;
}

const CRC_TABLE: number[] = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit += 1) {
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  }
  return value >>> 0;
});

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc = (crc >>> 8) ^ (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function createCoverPng(width: number, height: number, rgb: [number, number, number]): Buffer {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolor RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0; // filter type none
    for (let x = 0; x < width; x += 1) {
      const stripe = Math.floor((x + y) / 12) % 2 === 0;
      const factor = stripe ? 1 : 0.72;
      const offset = rowStart + 1 + x * 3;
      raw[offset] = Math.round(rgb[0] * factor);
      raw[offset + 1] = Math.round(rgb[1] * factor);
      raw[offset + 2] = Math.round(rgb[2] * factor);
    }
  }

  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

interface DemoListingSpec {
  title: string;
  platform: Platform;
  description: string;
  basePriceCents: number;
  stock: number;
  color: [number, number, number];
}

interface DemoShopSpec {
  vendorUsername: string;
  vendorEmail: string;
  name: string;
  description: string;
  color: [number, number, number];
  listings: DemoListingSpec[];
}

const DEMO_SHOPS: readonly DemoShopSpec[] = [
  {
    vendorUsername: 'pixel_haven',
    vendorEmail: 'pixel@onestopshop.local',
    name: 'Pixel Haven',
    description: 'Hand-picked indie and retro game keys at friendly prices.',
    color: [42, 120, 180],
    listings: [
      {
        title: 'Stellar Odyssey',
        platform: 'STEAM',
        description: 'Explore distant galaxies in this open-world space adventure.',
        basePriceCents: 3499,
        stock: 12,
        color: [40, 70, 170],
      },
      {
        title: 'Epic Quest IV',
        platform: 'EPIC',
        description: 'A classic fantasy RPG remastered for modern platforms.',
        basePriceCents: 2499,
        stock: 8,
        color: [120, 60, 170],
      },
      {
        title: 'Retro Legends Bundle',
        platform: 'GOG',
        description: 'Ten genre-defining retro classics in one DRM-free pack.',
        basePriceCents: 1599,
        stock: 5,
        color: [180, 100, 40],
      },
    ],
  },
  {
    vendorUsername: 'quest_market',
    vendorEmail: 'quest@onestopshop.local',
    name: 'Quest Market',
    description: 'Big releases and console favorites, delivered as game keys.',
    color: [150, 60, 80],
    listings: [
      {
        title: 'Sky Kingdoms',
        platform: 'STEAM',
        description: 'Build, explore, and defend floating islands with friends.',
        basePriceCents: 3999,
        stock: 10,
        color: [50, 140, 120],
      },
      {
        title: 'Console Adventure Deluxe',
        platform: 'PLAYSTATION',
        description: 'A cinematic action-adventure for the whole family.',
        basePriceCents: 4999,
        stock: 4,
        color: [90, 90, 110],
      },
      {
        title: 'Pocket Monsters Arena',
        platform: 'NINTENDO',
        description: 'Collect, train, and battle in a colorful handheld world.',
        basePriceCents: 4599,
        stock: 6,
        color: [160, 130, 30],
      },
    ],
  },
];

export async function seedDemoData(
  context: AppContext,
  options: SeedDemoOptions = {},
): Promise<SeedDemoResult> {
  const db: Db = context.db;
  const users = new UserRepository(db);
  const luck = new LuckRepository(db);
  const shops = new ShopRepository(db);
  const listings = new ListingRepository(db);
  const nowIso = (options.now ?? (() => new Date()))().toISOString();
  const rounds = options.bcryptRounds ?? 10;
  let usersCreated = 0;
  let shopsCreated = 0;
  let listingsCreated = 0;

  const adminResult = seedAdmin(db, { bcryptRounds: rounds, now: options.now });

  const ensureUser = (
    username: string,
    email: string,
    password: string,
    role: Role,
    approvalStatus: ApprovalStatus,
  ): UserDTO => {
    const existing =
      users.findRecordByEmail(email) ?? users.findRecordByUsername(username);
    if (existing) {
      return users.findById(existing.id) ?? existing;
    }
    const user = users.create({
      username,
      email,
      passwordHash: bcrypt.hashSync(password, rounds),
      role,
      approvalStatus,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    luck.create(user.id, nowIso);
    usersCreated += 1;
    return user;
  };

  ensureUser(
    'pending_vendor',
    'pending@onestopshop.local',
    DEMO_VENDOR_PASSWORD,
    'VENDOR',
    'PENDING',
  );
  ensureUser(
    'demo_customer',
    'customer@onestopshop.local',
    DEMO_CUSTOMER_PASSWORD,
    'CUSTOMER',
    'APPROVED',
  );

  for (const shopSpec of DEMO_SHOPS) {
    const vendor = ensureUser(
      shopSpec.vendorUsername,
      shopSpec.vendorEmail,
      DEMO_VENDOR_PASSWORD,
      'VENDOR',
      'APPROVED',
    );
    let shop: ShopDTO | null = shops.findByOwnerId(vendor.id);
    if (!shop) {
      const logoFile = await context.storage.saveImage(
        {
          buffer: createCoverPng(64, 64, shopSpec.color),
          mimetype: 'image/png',
        },
        'logos',
      );
      shop = shops.create({
        ownerId: vendor.id,
        name: shopSpec.name,
        description: shopSpec.description,
        logoUrl: logoFile.url,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      shopsCreated += 1;
    }

    const existingListings = listings.listByShopId(shop.id);
    for (const listingSpec of shopSpec.listings) {
      if (existingListings.some((item) => item.title === listingSpec.title)) {
        continue;
      }
      const coverFile = await context.storage.saveImage(
        {
          buffer: createCoverPng(160, 90, listingSpec.color),
          mimetype: 'image/png',
        },
        'covers',
      );
      const created: ListingDTO = listings.create({
        shopId: shop.id,
        title: listingSpec.title,
        platform: listingSpec.platform,
        description: listingSpec.description,
        basePriceCents: listingSpec.basePriceCents,
        stock: listingSpec.stock,
        coverImageUrl: coverFile.url,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      if (created.id > 0) {
        listingsCreated += 1;
      }
    }
  }

  return {
    admin: adminResult.user,
    usersCreated,
    shopsCreated,
    listingsCreated,
  };
}

if (require.main === module) {
  const config = loadConfig();
  const context = createContext(config);
  void seedDemoData(context, {
    bcryptRounds: config.nodeEnv === 'test' ? 4 : 10,
  })
    .then((result) => {
      console.log(
        `[seed:demo] admin=${result.admin.username} usersCreated=${result.usersCreated} shopsCreated=${result.shopsCreated} listingsCreated=${result.listingsCreated}`,
      );
    })
    .catch((error: unknown) => {
      console.error('[seed:demo] failed', error);
      process.exitCode = 1;
    })
    .finally(() => {
      closeContext(context);
    });
}
