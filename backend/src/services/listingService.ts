import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import { ListingRepository, type CatalogListingFilters } from '../repositories/listingRepository';
import { ShopRepository } from '../repositories/shopRepository';
import type { StorageService } from '../storage/StorageService';
import type { CatalogListingDTO, ListingDTO, ShopDTO } from '../types/domain';
import {
  listingCreateSchema,
  listingUpdateSchema,
  type ListingCreateInput,
  type ListingUpdateInput,
} from '../validation/catalog';
import { parseInput } from '../validation/parse';
import type { UploadedImage } from './shopService';

export interface ListingServiceOptions {
  db: Db;
  storage: StorageService;
  now?: () => Date;
}

export class ListingService {
  private readonly listings: ListingRepository;
  private readonly shops: ShopRepository;
  private readonly storage: StorageService;
  private readonly now: () => Date;

  constructor(options: ListingServiceOptions) {
    this.listings = new ListingRepository(options.db);
    this.shops = new ShopRepository(options.db);
    this.storage = options.storage;
    this.now = options.now ?? (() => new Date());
  }

  listCatalog(filters: CatalogListingFilters): CatalogListingDTO[] {
    return this.listings.listActiveWithShop(filters);
  }

  getCatalogListing(listingId: number): CatalogListingDTO {
    const listing = this.listings.findById(listingId);
    if (!listing || !listing.isActive) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    const shop = this.shops.findById(listing.shopId);
    if (!shop || !shop.isActive) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    return {
      ...listing,
      shop: {
        id: shop.id,
        name: shop.name,
        logoUrl: shop.logoUrl,
      },
    };
  }

  listVendorListings(vendorId: number): ListingDTO[] {
    const shop = this.shops.findByOwnerId(vendorId);
    if (!shop) {
      return [];
    }
    return this.listings.listByShopId(shop.id);
  }

  createVendorListing(vendorId: number, rawInput: unknown): ListingDTO {
    const input: ListingCreateInput = parseInput(
      listingCreateSchema,
      rawInput,
      'Invalid listing data.',
    );
    const shop = this.shops.findByOwnerId(vendorId);
    if (!shop) {
      throw new AppError(409, 'SHOP_REQUIRED', 'Create your shop before adding listings.');
    }
    const nowIso = this.now().toISOString();
    return this.listings.create({
      shopId: shop.id,
      title: input.title,
      platform: input.platform,
      description: input.description,
      basePriceCents: input.basePriceCents,
      stock: input.stock,
      isActive: input.isActive,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  updateVendorListing(vendorId: number, listingId: number, rawInput: unknown): ListingDTO {
    const input: ListingUpdateInput = parseInput(
      listingUpdateSchema,
      rawInput,
      'Invalid listing data.',
    );
    const listing = this.requireOwnedListing(vendorId, listingId);
    const updated = this.listings.update(
      listing.id,
      {
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.platform !== undefined ? { platform: input.platform } : {}),
        ...(input.description !== undefined ? { description: input.description } : {}),
        ...(input.basePriceCents !== undefined
          ? { basePriceCents: input.basePriceCents }
          : {}),
        ...(input.stock !== undefined ? { stock: input.stock } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      this.now().toISOString(),
    );
    if (!updated) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    return updated;
  }

  async deleteVendorListing(vendorId: number, listingId: number): Promise<void> {
    const listing = this.requireOwnedListing(vendorId, listingId);
    this.listings.delete(listing.id);
    if (listing.coverImageUrl) {
      await this.safeDelete(listing.coverImageUrl);
    }
  }

  async uploadVendorCover(
    vendorId: number,
    listingId: number,
    file: UploadedImage | undefined,
  ): Promise<ListingDTO> {
    const listing = this.requireOwnedListing(vendorId, listingId);
    if (!file) {
      throw new AppError(400, 'FILE_REQUIRED', 'An image file is required.');
    }

    const stored = await this.storage.saveImage(
      { buffer: file.buffer, mimetype: file.mimetype, size: file.size },
      'covers',
    );

    let updated: ListingDTO | null;
    try {
      updated = this.listings.update(
        listing.id,
        { coverImageUrl: stored.url },
        this.now().toISOString(),
      );
    } catch (error) {
      await this.safeDelete(stored.url);
      throw error;
    }

    if (!updated) {
      await this.safeDelete(stored.url);
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    if (listing.coverImageUrl) {
      await this.safeDelete(listing.coverImageUrl);
    }
    return updated;
  }

  private requireOwnedListing(vendorId: number, listingId: number): ListingDTO {
    const listing = this.listings.findById(listingId);
    if (!listing) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    const shop: ShopDTO | null = this.shops.findByOwnerId(vendorId);
    if (!shop || listing.shopId !== shop.id) {
      throw new AppError(403, 'FORBIDDEN', 'You do not own this listing.');
    }
    return listing;
  }

  private async safeDelete(url: string): Promise<void> {
    try {
      await this.storage.deleteByUrl(url);
    } catch {
      // Best-effort cleanup; do not fail the request if the old file is already gone.
    }
  }
}
