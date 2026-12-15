import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import { ListingRepository } from '../repositories/listingRepository';
import { ShopRepository } from '../repositories/shopRepository';
import type { RealtimeBus } from '../realtime/realtimeBus';
import type { StorageService } from '../storage/StorageService';
import type {
  AdminShopDTO,
  PricedListingDTO,
  ShopDTO,
} from '../types/domain';
import type { PricingService } from './pricingService';
import {
  shopCreateSchema,
  shopUpdateSchema,
  type ShopCreateInput,
  type ShopUpdateInput,
} from '../validation/catalog';
import { parseInput } from '../validation/parse';

export interface ShopServiceOptions {
  db: Db;
  storage: StorageService;
  pricingService: PricingService;
  realtimeBus?: RealtimeBus;
  now?: () => Date;
}

export interface UploadedImage {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

export class ShopService {
  private readonly shops: ShopRepository;
  private readonly listings: ListingRepository;
  private readonly storage: StorageService;
  private readonly pricingService: PricingService;
  private readonly realtimeBus: RealtimeBus | undefined;
  private readonly now: () => Date;

  constructor(options: ShopServiceOptions) {
    this.shops = new ShopRepository(options.db);
    this.listings = new ListingRepository(options.db);
    this.storage = options.storage;
    this.pricingService = options.pricingService;
    this.realtimeBus = options.realtimeBus;
    this.now = options.now ?? (() => new Date());
  }

  listActiveShops(): ShopDTO[] {
    return this.shops.listActive();
  }

  getActiveShopWithListings(
    userId: number,
    shopId: number,
  ): { shop: ShopDTO; listings: PricedListingDTO[] } {
    const shop = this.shops.findById(shopId);
    if (!shop || !shop.isActive) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    const listings = this.listings.listActiveByShopId(shopId);
    const prices = this.pricingService.getPricesForListings(
      userId,
      listings.map((listing) => listing.id),
    );
    return {
      shop,
      listings: listings.map((listing) => ({
        ...listing,
        price:
          prices.get(listing.id) ??
          this.pricingService.getUserPrice(userId, listing.id),
      })),
    };
  }

  getVendorShop(ownerId: number): ShopDTO | null {
    return this.shops.findByOwnerId(ownerId);
  }

  createVendorShop(ownerId: number, rawInput: unknown): ShopDTO {
    const input: ShopCreateInput = parseInput(
      shopCreateSchema,
      rawInput,
      'Invalid shop data.',
    );
    if (this.shops.findByOwnerId(ownerId)) {
      throw new AppError(409, 'SHOP_ALREADY_EXISTS', 'You already have a shop.');
    }
    const nowIso = this.now().toISOString();
    const shop = this.shops.create({
      ownerId,
      name: input.name,
      description: input.description,
      isActive: true,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    this.realtimeBus?.emitShopUpdated({ shopId: shop.id });
    return shop;
  }

  updateVendorShop(ownerId: number, rawInput: unknown): ShopDTO {
    const input: ShopUpdateInput = parseInput(
      shopUpdateSchema,
      rawInput,
      'Invalid shop data.',
    );
    const shop = this.shops.findByOwnerId(ownerId);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    const updated = this.shops.update(
      shop.id,
      {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      this.now().toISOString(),
    );
    if (!updated) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    this.realtimeBus?.emitShopUpdated({ shopId: updated.id });
    return updated;
  }

  async uploadVendorLogo(ownerId: number, file: UploadedImage | undefined): Promise<ShopDTO> {
    const shop = this.shops.findByOwnerId(ownerId);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    if (!file) {
      throw new AppError(400, 'FILE_REQUIRED', 'An image file is required.');
    }

    const stored = await this.storage.saveImage(
      { buffer: file.buffer, mimetype: file.mimetype, size: file.size },
      'logos',
    );

    let updated: ShopDTO | null;
    try {
      updated = this.shops.update(
        shop.id,
        { logoUrl: stored.url },
        this.now().toISOString(),
      );
    } catch (error) {
      await this.safeDelete(stored.url);
      throw error;
    }

    if (!updated) {
      await this.safeDelete(stored.url);
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    if (shop.logoUrl) {
      await this.safeDelete(shop.logoUrl);
    }
    this.realtimeBus?.emitShopUpdated({ shopId: updated.id });
    return updated;
  }

  adminListShops(): AdminShopDTO[] {
    return this.shops.listAllWithOwner();
  }

  adminUpdateShop(shopId: number, rawInput: unknown): ShopDTO {
    const input: ShopUpdateInput = parseInput(
      shopUpdateSchema,
      rawInput,
      'Invalid shop data.',
    );
    const shop = this.shops.findById(shopId);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    const updated = this.shops.update(
      shopId,
      {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      this.now().toISOString(),
    );
    if (!updated) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    this.realtimeBus?.emitShopUpdated({ shopId: updated.id });
    return updated;
  }

  async adminDeleteShop(shopId: number): Promise<void> {
    const shop = this.shops.findById(shopId);
    if (!shop) {
      throw new AppError(404, 'SHOP_NOT_FOUND', 'Shop not found.');
    }
    const mediaUrls = [
      ...(shop.logoUrl ? [shop.logoUrl] : []),
      ...this.listings.listCoverUrlsByShopId(shopId),
    ];
    this.shops.delete(shopId);
    this.realtimeBus?.emitShopUpdated({ shopId, deleted: true });
    for (const url of mediaUrls) {
      await this.safeDelete(url);
    }
  }

  private async safeDelete(url: string): Promise<void> {
    try {
      await this.storage.deleteByUrl(url);
    } catch {
      // Best-effort cleanup; missing files or invalid legacy URLs should not block DB changes.
    }
  }
}
