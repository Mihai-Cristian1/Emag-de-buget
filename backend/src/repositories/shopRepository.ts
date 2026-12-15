import type { Db } from '../db/connection';
import type { AdminShopDTO, ShopDTO } from '../types/domain';

interface ShopRow {
  id: number;
  owner_id: number;
  name: string;
  description: string;
  logo_url: string | null;
  is_active: number;
  created_at: string;
  updated_at: string;
}

interface AdminShopRow extends ShopRow {
  owner_username: string;
  owner_email: string;
}

export interface CreateShopInput {
  ownerId: number;
  name: string;
  description: string;
  logoUrl?: string | null;
  isActive?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface UpdateShopChanges {
  name?: string;
  description?: string;
  logoUrl?: string | null;
  isActive?: boolean;
}

function mapShopRow(row: ShopRow): ShopDTO {
  return {
    id: row.id,
    ownerId: row.owner_id,
    name: row.name,
    description: row.description,
    logoUrl: row.logo_url,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export class ShopRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  findById(id: number): ShopDTO | null {
    const row = this.db.prepare('SELECT * FROM shops WHERE id = ?').get(id) as
      | ShopRow
      | undefined;
    return row ? mapShopRow(row) : null;
  }

  findByOwnerId(ownerId: number): ShopDTO | null {
    const row = this.db.prepare('SELECT * FROM shops WHERE owner_id = ?').get(ownerId) as
      | ShopRow
      | undefined;
    return row ? mapShopRow(row) : null;
  }

  listActive(): ShopDTO[] {
    const rows = this.db
      .prepare('SELECT * FROM shops WHERE is_active = 1 ORDER BY name COLLATE NOCASE ASC')
      .all() as ShopRow[];
    return rows.map(mapShopRow);
  }

  listAllWithOwner(): AdminShopDTO[] {
    const rows = this.db
      .prepare(
        `SELECT s.*, u.username AS owner_username, u.email AS owner_email
         FROM shops s
         JOIN users u ON u.id = s.owner_id
         ORDER BY s.id DESC`,
      )
      .all() as AdminShopRow[];
    return rows.map((row) => ({
      ...mapShopRow(row),
      owner: {
        id: row.owner_id,
        username: row.owner_username,
        email: row.owner_email,
      },
    }));
  }

  create(input: CreateShopInput): ShopDTO {
    const result = this.db
      .prepare(
        `INSERT INTO shops (owner_id, name, description, logo_url, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.ownerId,
        input.name,
        input.description,
        input.logoUrl ?? null,
        input.isActive === false ? 0 : 1,
        input.createdAt,
        input.updatedAt,
      );
    const shop = this.findById(Number(result.lastInsertRowid));
    if (!shop) {
      throw new Error('Failed to load newly created shop.');
    }
    return shop;
  }

  update(id: number, changes: UpdateShopChanges, updatedAt: string): ShopDTO | null {
    const assignments: string[] = [];
    const values: Array<string | number | null> = [];

    if (changes.name !== undefined) {
      assignments.push('name = ?');
      values.push(changes.name);
    }
    if (changes.description !== undefined) {
      assignments.push('description = ?');
      values.push(changes.description);
    }
    if (changes.logoUrl !== undefined) {
      assignments.push('logo_url = ?');
      values.push(changes.logoUrl);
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
      .prepare(`UPDATE shops SET ${assignments.join(', ')} WHERE id = ?`)
      .run(...values);
    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM shops WHERE id = ?').run(id);
    return result.changes > 0;
  }
}
