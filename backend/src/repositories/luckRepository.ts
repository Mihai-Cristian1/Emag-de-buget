import type { Db } from '../db/connection';

interface LuckRow {
  user_id: number;
  accumulated_active_seconds: number;
  last_heartbeat_at: string | null;
  last_access_at: string;
  updated_at: string;
}

export interface LuckState {
  userId: number;
  accumulatedActiveSeconds: number;
  lastHeartbeatAt: string | null;
  lastAccessAt: string;
  updatedAt: string;
}

function mapRow(row: LuckRow): LuckState {
  return {
    userId: row.user_id,
    accumulatedActiveSeconds: row.accumulated_active_seconds,
    lastHeartbeatAt: row.last_heartbeat_at,
    lastAccessAt: row.last_access_at,
    updatedAt: row.updated_at,
  };
}

export class LuckRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  create(userId: number, nowIso: string): void {
    this.db
      .prepare(
        `INSERT INTO user_luck
           (user_id, accumulated_active_seconds, last_heartbeat_at, last_access_at, updated_at)
         VALUES (?, 0, ?, ?, ?)`,
      )
      .run(userId, nowIso, nowIso, nowIso);
  }

  get(userId: number): LuckState | null {
    const row = this.db
      .prepare('SELECT * FROM user_luck WHERE user_id = ?')
      .get(userId) as LuckRow | undefined;
    return row ? mapRow(row) : null;
  }

  touchAccess(userId: number, nowIso: string): void {
    const result = this.db
      .prepare(
        `UPDATE user_luck
         SET last_access_at = ?, last_heartbeat_at = ?, updated_at = ?
         WHERE user_id = ?`,
      )
      .run(nowIso, nowIso, nowIso, userId);
    if (result.changes === 0) {
      this.create(userId, nowIso);
    }
  }

  updateAfterHeartbeat(
    userId: number,
    accumulatedActiveSeconds: number,
    nowIso: string,
  ): void {
    this.db
      .prepare(
        `UPDATE user_luck
         SET accumulated_active_seconds = ?,
             last_heartbeat_at = ?,
             last_access_at = ?,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(accumulatedActiveSeconds, nowIso, nowIso, nowIso, userId);
  }

  resetInactivity(userId: number, nowIso: string): void {
    const reset = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE user_luck
           SET accumulated_active_seconds = 0,
               last_heartbeat_at = ?,
               updated_at = ?
           WHERE user_id = ?`,
        )
        .run(nowIso, nowIso, userId);
      this.db
        .prepare('UPDATE user_prices SET pity_count = 0 WHERE user_id = ?')
        .run(userId);
    });
    reset();
  }

  resetActiveTime(userId: number, nowIso: string): void {
    this.db
      .prepare(
        `UPDATE user_luck
         SET accumulated_active_seconds = 0,
             last_heartbeat_at = ?,
             last_access_at = ?,
             updated_at = ?
         WHERE user_id = ?`,
      )
      .run(nowIso, nowIso, nowIso, userId);
  }

  resetPityForListings(userId: number, listingIds: readonly number[]): void {
    if (listingIds.length === 0) {
      return;
    }
    const placeholders = listingIds.map(() => '?').join(', ');
    this.db
      .prepare(
        `UPDATE user_prices
         SET pity_count = 0
         WHERE user_id = ? AND listing_id IN (${placeholders})`,
      )
      .run(userId, ...listingIds);
  }
}
