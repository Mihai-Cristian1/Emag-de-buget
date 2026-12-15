import type { Db } from '../db/connection';
import type { PriceBreakdown, PriceRollRecord } from '../types/pricing';

interface UserPriceRow {
  id: number;
  user_id: number;
  listing_id: number;
  base_price_cents: number;
  tax_cents: number;
  margin_rate: number;
  margin_cents: number;
  final_price_cents: number;
  luck_factor: number;
  pity_count: number;
  rolled_at: string;
}

interface PriceRollRow {
  id: number;
  user_id: number;
  listing_id: number;
  base_price_cents: number;
  tax_cents: number;
  margin_cents: number;
  final_price_cents: number;
  margin_rate: number;
  luck_factor: number;
  pity_before: number;
  pity_after: number;
  forced_pity: number;
  created_at: string;
}

export interface UpsertUserPriceInput {
  userId: number;
  listingId: number;
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  luckFactor: number;
  pityCount: number;
  rolledAt: string;
}

export interface InsertPriceRollInput {
  userId: number;
  listingId: number;
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  luckFactor: number;
  pityBefore: number;
  pityAfter: number;
  forcedPity: boolean;
  rolledAt: string;
}

function mapUserPriceRow(row: UserPriceRow): PriceBreakdown {
  return {
    basePriceCents: row.base_price_cents,
    taxCents: row.tax_cents,
    marginRate: row.margin_rate,
    marginCents: row.margin_cents,
    finalPriceCents: row.final_price_cents,
    luckFactor: row.luck_factor,
    pityCount: row.pity_count,
    rolledAt: row.rolled_at,
  };
}

function mapRollRow(row: PriceRollRow): PriceRollRecord {
  return {
    id: row.id,
    userId: row.user_id,
    listingId: row.listing_id,
    basePriceCents: row.base_price_cents,
    taxCents: row.tax_cents,
    marginRate: row.margin_rate,
    marginCents: row.margin_cents,
    finalPriceCents: row.final_price_cents,
    luckFactor: row.luck_factor,
    pityCount: row.pity_after,
    pityBefore: row.pity_before,
    pityAfter: row.pity_after,
    forcedPity: row.forced_pity === 1,
    rolledAt: row.created_at,
  };
}

export class PriceRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  findByUserAndListing(userId: number, listingId: number): PriceBreakdown | null {
    const row = this.db
      .prepare('SELECT * FROM user_prices WHERE user_id = ? AND listing_id = ?')
      .get(userId, listingId) as UserPriceRow | undefined;
    return row ? mapUserPriceRow(row) : null;
  }

  upsertUserPrice(input: UpsertUserPriceInput): PriceBreakdown {
    this.db
      .prepare(
        `INSERT INTO user_prices
           (user_id, listing_id, base_price_cents, tax_cents, margin_rate, margin_cents,
            final_price_cents, luck_factor, pity_count, rolled_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id, listing_id) DO UPDATE SET
           base_price_cents = excluded.base_price_cents,
           tax_cents = excluded.tax_cents,
           margin_rate = excluded.margin_rate,
           margin_cents = excluded.margin_cents,
           final_price_cents = excluded.final_price_cents,
           luck_factor = excluded.luck_factor,
           pity_count = excluded.pity_count,
           rolled_at = excluded.rolled_at`,
      )
      .run(
        input.userId,
        input.listingId,
        input.basePriceCents,
        input.taxCents,
        input.marginRate,
        input.marginCents,
        input.finalPriceCents,
        input.luckFactor,
        input.pityCount,
        input.rolledAt,
      );

    const saved = this.findByUserAndListing(input.userId, input.listingId);
    if (!saved) {
      throw new Error('Failed to load saved user price.');
    }
    return saved;
  }

  insertRoll(input: InsertPriceRollInput, maxHistory: number): void {
    this.db
      .prepare(
        `INSERT INTO price_rolls
           (user_id, listing_id, base_price_cents, tax_cents, margin_cents, final_price_cents,
            margin_rate, luck_factor, pity_before, pity_after, forced_pity, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.userId,
        input.listingId,
        input.basePriceCents,
        input.taxCents,
        input.marginCents,
        input.finalPriceCents,
        input.marginRate,
        input.luckFactor,
        input.pityBefore,
        input.pityAfter,
        input.forcedPity ? 1 : 0,
        input.rolledAt,
      );

    this.db
      .prepare(
        `DELETE FROM price_rolls
         WHERE user_id = ? AND listing_id = ?
           AND id NOT IN (
             SELECT id FROM price_rolls
             WHERE user_id = ? AND listing_id = ?
             ORDER BY id DESC
             LIMIT ?
           )`,
      )
      .run(input.userId, input.listingId, input.userId, input.listingId, maxHistory);
  }

  listRolls(userId: number, listingId: number, limit: number): PriceRollRecord[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM price_rolls
         WHERE user_id = ? AND listing_id = ?
         ORDER BY id DESC
         LIMIT ?`,
      )
      .all(userId, listingId, limit) as PriceRollRow[];
    return rows.map(mapRollRow);
  }
}
