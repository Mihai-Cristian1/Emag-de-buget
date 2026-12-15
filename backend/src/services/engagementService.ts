import { PRICING } from '../config/pricing';
import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import { LuckRepository } from '../repositories/luckRepository';
import type { LuckSummary } from '../types/domain';
import { computeLuckFactor } from '../utils/luck';

const INACTIVITY_MS = PRICING.PITY_INACTIVITY_DAYS * 24 * 60 * 60 * 1000;

export interface EngagementServiceOptions {
  db: Db;
  now?: () => Date;
}

export class EngagementService {
  private readonly db: Db;
  private readonly luck: LuckRepository;
  private readonly now: () => Date;

  constructor(options: EngagementServiceOptions) {
    this.db = options.db;
    this.luck = new LuckRepository(options.db);
    this.now = options.now ?? (() => new Date());
  }

  touchAccess(userId: number, at: Date = this.now()): void {
    this.luck.touchAccess(userId, at.toISOString());
  }

  applyInactivityResetIfNeeded(userId: number, at: Date = this.now()): boolean {
    const state = this.luck.get(userId);
    if (!state) {
      return false;
    }
    const lastAccessMs = Date.parse(state.lastAccessAt);
    if (Number.isFinite(lastAccessMs) && at.getTime() - lastAccessMs > INACTIVITY_MS) {
      this.luck.resetInactivity(userId, at.toISOString());
      return true;
    }
    return false;
  }

  resetAfterPurchase(
    userId: number,
    purchasedListingIds: readonly number[],
    at: Date = this.now(),
  ): void {
    const iso = at.toISOString();
    const reset = this.db.transaction(() => {
      this.luck.resetActiveTime(userId, iso);
      this.luck.resetPityForListings(userId, purchasedListingIds);
    });
    reset();
  }

  heartbeat(userId: number, at: Date = this.now()): LuckSummary {
    const iso = at.toISOString();

    const runHeartbeat = this.db.transaction((): LuckSummary => {
      this.applyInactivityResetIfNeeded(userId, at);

      let state = this.luck.get(userId);
      if (!state) {
        this.luck.create(userId, iso);
        state = this.luck.get(userId);
      }
      if (!state) {
        throw new AppError(500, 'LUCK_STATE_MISSING', 'Unable to load luck state.');
      }

      let creditSeconds = 0;
      if (state.lastHeartbeatAt) {
        const lastHeartbeatMs = Date.parse(state.lastHeartbeatAt);
        if (Number.isFinite(lastHeartbeatMs)) {
          const elapsedSeconds = (at.getTime() - lastHeartbeatMs) / 1000;
          if (elapsedSeconds > 0) {
            creditSeconds = Math.min(
              PRICING.HEARTBEAT_MAX_CREDIT_SECONDS,
              Math.floor(elapsedSeconds),
            );
          }
        }
      }

      const accumulatedActiveSeconds = Math.min(
        PRICING.LUCK_MAX_SECONDS,
        state.accumulatedActiveSeconds + creditSeconds,
      );

      this.luck.updateAfterHeartbeat(userId, accumulatedActiveSeconds, iso);

      return {
        accumulatedActiveSeconds,
        luckFactor: computeLuckFactor(accumulatedActiveSeconds),
        lastAccessAt: iso,
      };
    });

    return runHeartbeat();
  }
}
