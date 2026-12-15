import { PRICING } from '../config/pricing';
import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import { ListingRepository } from '../repositories/listingRepository';
import { LuckRepository } from '../repositories/luckRepository';
import { PriceRepository } from '../repositories/priceRepository';
import type { ListingDTO } from '../types/domain';
import type { ListingPrice, PriceBreakdown, PriceRollRecord } from '../types/pricing';
import { computeLuckFactor } from '../utils/luck';
import type { EngagementService } from './engagementService';
import { PricingEngine } from './pricingEngine';

export interface PricingServiceOptions {
  db: Db;
  engagementService: EngagementService;
  engine?: PricingEngine;
  now?: () => Date;
}

export class PricingService {
  private readonly db: Db;
  private readonly engagement: EngagementService;
  private readonly listings: ListingRepository;
  private readonly luck: LuckRepository;
  private readonly prices: PriceRepository;
  private readonly engine: PricingEngine;
  private readonly now: () => Date;

  constructor(options: PricingServiceOptions) {
    this.db = options.db;
    this.engagement = options.engagementService;
    this.listings = new ListingRepository(options.db);
    this.luck = new LuckRepository(options.db);
    this.prices = new PriceRepository(options.db);
    this.engine = options.engine ?? new PricingEngine();
    this.now = options.now ?? (() => new Date());
  }

  ensureUserPrices(userId: number, at: Date = this.now()): void {
    this.engagement.applyInactivityResetIfNeeded(userId, at);
    const listings = this.listings.listActiveBasePrices();
    for (const listing of listings) {
      const existing = this.prices.findByUserAndListing(userId, listing.id);
      if (!existing || existing.basePriceCents !== listing.basePriceCents) {
        this.rollForListing(userId, listing, at);
      }
    }
  }

  rollForUserListing(userId: number, listingId: number, at: Date = this.now()): PriceBreakdown {
    const listing = this.listings.findById(listingId);
    if (!listing) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    this.engagement.applyInactivityResetIfNeeded(userId, at);
    return this.rollForListing(userId, listing, at);
  }

  rollAllForUser(userId: number, at: Date = this.now()): ListingPrice[] {
    this.engagement.applyInactivityResetIfNeeded(userId, at);
    const listings = this.listings.listActiveBasePrices();
    return listings.map((listing) => ({
      listingId: listing.id,
      price: this.rollForListing(userId, listing, at),
    }));
  }

  getUserPrice(userId: number, listingId: number, at: Date = this.now()): PriceBreakdown {
    this.engagement.applyInactivityResetIfNeeded(userId, at);
    const listing = this.listings.findById(listingId);
    if (!listing) {
      throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing not found.');
    }
    const existing = this.prices.findByUserAndListing(userId, listingId);
    if (!existing || existing.basePriceCents !== listing.basePriceCents) {
      return this.rollForListing(userId, listing, at);
    }
    return existing;
  }

  getPricesForListings(
    userId: number,
    listingIds: readonly number[],
    at: Date = this.now(),
  ): Map<number, PriceBreakdown> {
    this.ensureUserPrices(userId, at);
    const result = new Map<number, PriceBreakdown>();
    for (const listingId of listingIds) {
      const price = this.getUserPrice(userId, listingId, at);
      result.set(listingId, price);
    }
    return result;
  }

  getPriceHistory(userId: number, listingId: number, limit = 10): PriceRollRecord[] {
    const safeLimit = Math.min(
      PRICING.MAX_PRICE_HISTORY,
      Math.max(1, Math.floor(limit)),
    );
    return this.prices.listRolls(userId, listingId, safeLimit);
  }

  private rollForListing(
    userId: number,
    listing: Pick<ListingDTO, 'id' | 'basePriceCents'>,
    at: Date,
  ): PriceBreakdown {
    const iso = at.toISOString();
    const luckState = this.ensureLuckState(userId, iso);
    const existing = this.prices.findByUserAndListing(userId, listing.id);
    const pityBefore = existing?.pityCount ?? 0;
    const luckFactor = computeLuckFactor(luckState.accumulatedActiveSeconds);

    const computation = this.engine.roll(
      listing.basePriceCents,
      luckFactor,
      pityBefore,
    );

    const saveRoll = this.db.transaction(() => {
      const saved = this.prices.upsertUserPrice({
        userId,
        listingId: listing.id,
        basePriceCents: computation.basePriceCents,
        taxCents: computation.taxCents,
        marginRate: computation.marginRate,
        marginCents: computation.marginCents,
        finalPriceCents: computation.finalPriceCents,
        luckFactor: computation.luckFactor,
        pityCount: computation.pityAfter,
        rolledAt: iso,
      });
      this.prices.insertRoll(
        {
          userId,
          listingId: listing.id,
          basePriceCents: computation.basePriceCents,
          taxCents: computation.taxCents,
          marginRate: computation.marginRate,
          marginCents: computation.marginCents,
          finalPriceCents: computation.finalPriceCents,
          luckFactor: computation.luckFactor,
          pityBefore: computation.pityBefore,
          pityAfter: computation.pityAfter,
          forcedPity: computation.forcedPity,
          rolledAt: iso,
        },
        PRICING.MAX_PRICE_HISTORY,
      );
      return saved;
    });

    return saveRoll();
  }

  private ensureLuckState(userId: number, iso: string) {
    let state = this.luck.get(userId);
    if (!state) {
      this.luck.create(userId, iso);
      state = this.luck.get(userId);
    }
    if (!state) {
      throw new AppError(500, 'LUCK_STATE_MISSING', 'Unable to load luck state.');
    }
    return state;
  }
}
