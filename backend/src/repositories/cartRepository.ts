import type { Db } from '../db/connection';
import type { CartListingSummary } from '../types/cart';
import type { Platform } from '../types/domain';

interface CartRow {
  id: number;
  user_id: number;
  listing_id: number;
  quantity: number;
  base_price_cents: number;
  tax_cents: number;
  margin_cents: number;
  final_price_cents: number;
  margin_rate: number;
  locked_at: string;
  locked_until: string;
}

interface JoinedCartRow extends CartRow {
  listing_title: string;
  listing_platform: Platform;
  cover_image_url: string | null;
  stock: number;
  listing_is_active: number;
  shop_id: number;
  shop_name: string;
  shop_is_active: number;
}

export interface CartRowRecord {
  id: number;
  userId: number;
  listingId: number;
  quantity: number;
  basePriceCents: number;
  taxCents: number;
  marginCents: number;
  finalPriceCents: number;
  marginRate: number;
  lockedAt: string;
  lockedUntil: string;
}

export interface JoinedCartRecord extends CartRowRecord {
  listing: CartListingSummary;
}

export interface CreateCartItemInput {
  userId: number;
  listingId: number;
  quantity: number;
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  lockedAt: string;
  lockedUntil: string;
}

export interface CartSnapshotInput {
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  lockedAt: string;
  lockedUntil: string;
}

function mapCartRow(row: CartRow): CartRowRecord {
  return {
    id: row.id,
    userId: row.user_id,
    listingId: row.listing_id,
    quantity: row.quantity,
    basePriceCents: row.base_price_cents,
    taxCents: row.tax_cents,
    marginCents: row.margin_cents,
    finalPriceCents: row.final_price_cents,
    marginRate: row.margin_rate,
    lockedAt: row.locked_at,
    lockedUntil: row.locked_until,
  };
}

function mapJoinedRow(row: JoinedCartRow): JoinedCartRecord {
  return {
    ...mapCartRow(row),
    listing: {
      id: row.listing_id,
      title: row.listing_title,
      platform: row.listing_platform,
      coverImageUrl: row.cover_image_url,
      stock: row.stock,
      isActive: row.listing_is_active === 1,
      shopId: row.shop_id,
      shopName: row.shop_name,
      shopIsActive: row.shop_is_active === 1,
    },
  };
}

export class CartRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  listJoinedByUserId(userId: number): JoinedCartRecord[] {
    const rows = this.db
      .prepare(
        `SELECT ci.*,
                l.title AS listing_title,
                l.platform AS listing_platform,
                l.cover_image_url AS cover_image_url,
                l.stock AS stock,
                l.is_active AS listing_is_active,
                s.id AS shop_id,
                s.name AS shop_name,
                s.is_active AS shop_is_active
         FROM cart_items ci
         JOIN listings l ON l.id = ci.listing_id
         JOIN shops s ON s.id = l.shop_id
         WHERE ci.user_id = ?
         ORDER BY ci.id ASC`,
      )
      .all(userId) as JoinedCartRow[];
    return rows.map(mapJoinedRow);
  }

  findRowById(id: number): CartRowRecord | null {
    const row = this.db.prepare('SELECT * FROM cart_items WHERE id = ?').get(id) as
      | CartRow
      | undefined;
    return row ? mapCartRow(row) : null;
  }

  findByUserAndListing(userId: number, listingId: number): CartRowRecord | null {
    const row = this.db
      .prepare('SELECT * FROM cart_items WHERE user_id = ? AND listing_id = ?')
      .get(userId, listingId) as CartRow | undefined;
    return row ? mapCartRow(row) : null;
  }

  create(input: CreateCartItemInput): CartRowRecord {
    const result = this.db
      .prepare(
        `INSERT INTO cart_items
           (user_id, listing_id, quantity, base_price_cents, tax_cents, margin_cents,
            final_price_cents, margin_rate, locked_at, locked_until)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.userId,
        input.listingId,
        input.quantity,
        input.basePriceCents,
        input.taxCents,
        input.marginCents,
        input.finalPriceCents,
        input.marginRate,
        input.lockedAt,
        input.lockedUntil,
      );
    const row = this.findRowById(Number(result.lastInsertRowid));
    if (!row) {
      throw new Error('Failed to load newly created cart item.');
    }
    return row;
  }

  updateQuantity(id: number, quantity: number): void {
    this.db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, id);
  }

  updateSnapshot(id: number, snapshot: CartSnapshotInput): void {
    this.db
      .prepare(
        `UPDATE cart_items
         SET base_price_cents = ?,
             tax_cents = ?,
             margin_rate = ?,
             margin_cents = ?,
             final_price_cents = ?,
             locked_at = ?,
             locked_until = ?
         WHERE id = ?`,
      )
      .run(
        snapshot.basePriceCents,
        snapshot.taxCents,
        snapshot.marginRate,
        snapshot.marginCents,
        snapshot.finalPriceCents,
        snapshot.lockedAt,
        snapshot.lockedUntil,
        id,
      );
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM cart_items WHERE id = ?').run(id);
    return result.changes > 0;
  }

  deleteByUserId(userId: number): void {
    this.db.prepare('DELETE FROM cart_items WHERE user_id = ?').run(userId);
  }
}
