import { PRICING } from '../config/pricing';
import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import { CartRepository, type CartRowRecord } from '../repositories/cartRepository';
import { ListingRepository } from '../repositories/listingRepository';
import { ShopRepository } from '../repositories/shopRepository';
import type { CartItemDTO, CartTotals, CartView } from '../types/cart';
import type { ListingDTO } from '../types/domain';
import type { PriceBreakdown } from '../types/pricing';
import {
  addCartItemSchema,
  updateCartItemSchema,
  type AddCartItemInput,
  type UpdateCartItemInput,
} from '../validation/cart';
import { parseInput } from '../validation/parse';
import type { PricingService } from './pricingService';

export interface CartServiceOptions {
  db: Db;
  pricingService: PricingService;
  now?: () => Date;
}

export class CartService {
  private readonly carts: CartRepository;
  private readonly listings: ListingRepository;
  private readonly shops: ShopRepository;
  private readonly pricingService: PricingService;
  private readonly now: () => Date;

  constructor(options: CartServiceOptions) {
    this.carts = new CartRepository(options.db);
    this.listings = new ListingRepository(options.db);
    this.shops = new ShopRepository(options.db);
    this.pricingService = options.pricingService;
    this.now = options.now ?? (() => new Date());
  }

  getCart(userId: number, at: Date = this.now()): CartView {
    const records = this.carts.listJoinedByUserId(userId);
    const nowMs = at.getTime();
    const items: CartItemDTO[] = records.map((record) => {
      const lockedUntilMs = Date.parse(record.lockedUntil);
      const expired = !Number.isFinite(lockedUntilMs) || lockedUntilMs <= nowMs;
      return {
        id: record.id,
        listingId: record.listingId,
        quantity: record.quantity,
        basePriceCents: record.basePriceCents,
        taxCents: record.taxCents,
        marginRate: record.marginRate,
        marginCents: record.marginCents,
        finalPriceCents: record.finalPriceCents,
        lockedAt: record.lockedAt,
        lockedUntil: record.lockedUntil,
        expired,
        lineTotalCents: record.finalPriceCents * record.quantity,
        listing: record.listing,
      };
    });

    const totals: CartTotals = {
      subtotalCents: 0,
      taxCents: 0,
      marginCents: 0,
      totalCents: 0,
    };
    for (const item of items) {
      totals.subtotalCents += item.basePriceCents * item.quantity;
      totals.taxCents += item.taxCents * item.quantity;
      totals.marginCents += item.marginCents * item.quantity;
      totals.totalCents += item.finalPriceCents * item.quantity;
    }

    return { items, totals };
  }

  addItem(userId: number, rawInput: unknown, at: Date = this.now()): CartView {
    const input: AddCartItemInput = parseInput(
      addCartItemSchema,
      rawInput,
      'Invalid cart item data.',
    );
    const listing = this.requirePurchasableListing(input.listingId, input.quantity);
    const existing = this.carts.findByUserAndListing(userId, input.listingId);
    const nowIso = at.toISOString();
    const lockedUntil = new Date(at.getTime() + PRICING.PRICE_LOCK_MS).toISOString();

    if (existing) {
      const existingUntilMs = Date.parse(existing.lockedUntil);
      const lockExpired = !Number.isFinite(existingUntilMs) || existingUntilMs <= at.getTime();
      if (lockExpired) {
        const price = this.pricingService.getUserPrice(userId, listing.id, at);
        this.carts.updateSnapshot(existing.id, this.snapshotFromPrice(price, nowIso, lockedUntil));
      }
      this.carts.updateQuantity(existing.id, input.quantity);
    } else {
      const price = this.pricingService.getUserPrice(userId, listing.id, at);
      this.carts.create({
        userId,
        listingId: listing.id,
        quantity: input.quantity,
        ...this.snapshotFromPrice(price, nowIso, lockedUntil),
      });
    }

    return this.getCart(userId, at);
  }

  updateQuantity(
    userId: number,
    itemId: number,
    rawInput: unknown,
    at: Date = this.now(),
  ): CartView {
    const input: UpdateCartItemInput = parseInput(
      updateCartItemSchema,
      rawInput,
      'Invalid cart item data.',
    );
    const row = this.requireOwnedItem(userId, itemId);
    this.requirePurchasableListing(row.listingId, input.quantity);
    this.carts.updateQuantity(row.id, input.quantity);
    return this.getCart(userId, at);
  }

  removeItem(userId: number, itemId: number, at: Date = this.now()): CartView {
    const row = this.requireOwnedItem(userId, itemId);
    this.carts.delete(row.id);
    return this.getCart(userId, at);
  }

  refreshItem(userId: number, itemId: number, at: Date = this.now()): CartView {
    const row = this.requireOwnedItem(userId, itemId);
    const listing = this.requirePurchasableListing(row.listingId, row.quantity);
    const price = this.pricingService.getUserPrice(userId, listing.id, at);
    const nowIso = at.toISOString();
    const lockedUntil = new Date(at.getTime() + PRICING.PRICE_LOCK_MS).toISOString();
    this.carts.updateSnapshot(row.id, this.snapshotFromPrice(price, nowIso, lockedUntil));
    return this.getCart(userId, at);
  }

  private requireOwnedItem(userId: number, itemId: number): CartRowRecord {
    const row = this.carts.findRowById(itemId);
    if (!row || row.userId !== userId) {
      throw new AppError(404, 'CART_ITEM_NOT_FOUND', 'Cart item not found.');
    }
    return row;
  }

  private requirePurchasableListing(listingId: number, quantity: number): ListingDTO {
    const listing = this.listings.findById(listingId);
    if (!listing) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    const shop = this.shops.findById(listing.shopId);
    if (!listing.isActive || !shop || !shop.isActive) {
      throw new AppError(409, 'LISTING_UNAVAILABLE', 'This listing is no longer available.');
    }
    if (listing.stock < quantity) {
      throw new AppError(409, 'OUT_OF_STOCK', 'Not enough stock is available for this listing.', {
        available: listing.stock,
      });
    }
    return listing;
  }

  private snapshotFromPrice(
    price: PriceBreakdown,
    lockedAt: string,
    lockedUntil: string,
  ): {
    basePriceCents: number;
    taxCents: number;
    marginRate: number;
    marginCents: number;
    finalPriceCents: number;
    lockedAt: string;
    lockedUntil: string;
  } {
    return {
      basePriceCents: price.basePriceCents,
      taxCents: price.taxCents,
      marginRate: price.marginRate,
      marginCents: price.marginCents,
      finalPriceCents: price.finalPriceCents,
      lockedAt,
      lockedUntil,
    };
  }
}
