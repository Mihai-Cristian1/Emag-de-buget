import type { Db } from '../db/connection';
import type { CatalogListingDTO, ListingDTO, Platform } from '../types/domain';

interface ListingRow {
  id: number;
  shop_id: number;
  title: string;
  platform: Platform;
  description: string;
  base_price_cents: number;
  stock: number;
  cover_image_url: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface CatalogListingRow extends ListingRow {
  shop_name: string;
  shop_logo_url: string | null;
  shop_is_active: number;
}

export interface CreateListingInput {
  shopId: number;
  title: string;
  platform: Platform;
  description: string;
  basePriceCents: number;
  stock: number;
  coverImageUrl?: string | null;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateListingChanges {
  title?: string;
  platform?: Platform;
  description?: string;
  basePriceCents?: number;
  stock?: number;
  coverImageUrl?: string | null;
  isActive?: boolean;
}

export interface CatalogListingFilters {
  search?: string;
  platform?: Platform;
  shopId?: number;
}

function mapListingRow(row: ListingRow): ListingDTO {
  return {
    id: row.id,
    shopId: row.shop_id,
    title: row.title,
    platform: row.platform,
    description: row.description,
    basePriceCents: row.base_price_cents,
    stock: row.stock,
    coverImageUrl: row.cover_image_url,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapCatalogRow(row: CatalogListingRow): CatalogListingDTO {
  return {
    ...mapListingRow(row),
    shop: {
      id: row.shop_id,
      name: row.shop_name,
      logoUrl: row.shop_logo_url,
    },
  };
}

export class ListingRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  findById(id: number): ListingDTO | null {
    const row = this.db.prepare('SELECT * FROM listings WHERE id = ?').get(id) as
      | ListingRow
      | undefined;
    return row ? mapListingRow(row) : null;
  }

  listActiveBasePrices(): Array<{ id: number; basePriceCents: number }> {
    const rows = this.db
      .prepare(
        `SELECT l.id, l.base_price_cents
         FROM listings l
         JOIN shops s ON s.id = l.shop_id
         WHERE l.is_active = 1 AND s.is_active = 1
         ORDER BY l.id ASC`,
      )
      .all() as Array<{ id: number; base_price_cents: number }>;
    return rows.map((row) => ({
      id: row.id,
      basePriceCents: row.base_price_cents,
    }));
  }

  listActiveByShopId(shopId: number): ListingDTO[] {
    const rows = this.db
      .prepare(
        `SELECT * FROM listings
         WHERE shop_id = ? AND is_active = 1
         ORDER BY title COLLATE NOCASE ASC`,
      )
      .all(shopId) as ListingRow[];
    return rows.map(mapListingRow);
  }

  listByShopId(shopId: number): ListingDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM listings WHERE shop_id = ? ORDER BY id DESC')
      .all(shopId) as ListingRow[];
    return rows.map(mapListingRow);
  }

  listActiveWithShop(filters: CatalogListingFilters): CatalogListingDTO[] {
    const conditions = ['l.is_active = 1', 's.is_active = 1'];
    const values: Array<string | number> = [];

    if (filters.search && filters.search.trim() !== '') {
      conditions.push('instr(lower(l.title), lower(?)) > 0');
      values.push(filters.search.trim());
    }
    if (filters.platform) {
      conditions.push('l.platform = ?');
      values.push(filters.platform);
    }
    if (filters.shopId !== undefined) {
      conditions.push('l.shop_id = ?');
      values.push(filters.shopId);
    }

    const rows = this.db
      .prepare(
        `SELECT l.*, s.name AS shop_name, s.logo_url AS shop_logo_url,
                s.is_active AS shop_is_active
         FROM listings l
         JOIN shops s ON s.id = l.shop_id
         WHERE ${conditions.join(' AND ')}
         ORDER BY l.id DESC`,
      )
      .all(...values) as CatalogListingRow[];

    return rows.map(mapCatalogRow);
  }

  listCoverUrlsByShopId(shopId: number): string[] {
    const rows = this.db
      .prepare(
        `SELECT cover_image_url FROM listings
         WHERE shop_id = ? AND cover_image_url IS NOT NULL`,
      )
      .all(shopId) as Array<{ cover_image_url: string }>;
    return rows.map((row) => row.cover_image_url);
  }

  create(input: CreateListingInput): ListingDTO {
    const result = this.db
      .prepare(
        `INSERT INTO listings
           (shop_id, title, platform, description, base_price_cents, stock, cover_image_url,
            is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.shopId,
        input.title,
        input.platform,
        input.description,
        input.basePriceCents,
        input.stock,
        input.coverImageUrl ?? null,
        input.isActive === false ? 0 : 1,
        input.createdAt,
        input.updatedAt,
      );
    const listing = this.findById(Number(result.lastInsertRowid));
    if (!listing) {
      throw new Error('Failed to load newly created listing.');
    }
    return listing;
  }

  update(id: number, changes: UpdateListingChanges, updatedAt: string): ListingDTO | null {
    const assignments: string[] = [];
    const values: Array<string | number | null> = [];

    if (changes.title !== undefined) {
      assignments.push('title = ?');
      values.push(changes.title);
    }
    if (changes.platform !== undefined) {
      assignments.push('platform = ?');
      values.push(changes.platform);
    }
    if (changes.description !== undefined) {
      assignments.push('description = ?');
      values.push(changes.description);
    }
    if (changes.basePriceCents !== undefined) {
      assignments.push('base_price_cents = ?');
      values.push(changes.basePriceCents);
    }
    if (changes.stock !== undefined) {
      assignments.push('stock = ?');
      values.push(changes.stock);
    }
    if (changes.coverImageUrl !== undefined) {
      assignments.push('cover_image_url = ?');
      values.push(changes.coverImageUrl);
    }
    if (changes.isActive !== undefined) {
      assignments.push('is_active = ?');
      values.push(changes.isActive ? 1 : 0);
    }

    if (assignments.length === 0) {
      return this.findById(id);
    }

    assignments.push('updated_at = ?');
    values.push(updatedAt);
    values.push(id);

    this.db
      .prepare(`UPDATE listings SET ${assignments.join(', ')} WHERE id = ?`)
      .run(...values);
    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM listings WHERE id = ?').run(id);
    return result.changes > 0;
  }
}
