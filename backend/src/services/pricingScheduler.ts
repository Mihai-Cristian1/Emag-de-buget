import { PRICING } from '../config/pricing';
import type { ListingPrice } from '../types/pricing';

export interface PricingSchedulerOptions {
  refreshMs?: number;
  rollAllForUser: (userId: number) => ListingPrice[];
  onPrices: (userId: number, prices: ListingPrice[]) => void;
  onError?: (error: unknown) => void;
}

interface UserTimer {
  timer: ReturnType<typeof setInterval>;
  connections: number;
}

export class PricingScheduler {
  private readonly refreshMs: number;
  private readonly rollAllForUser: (userId: number) => ListingPrice[];
  private readonly onPrices: (userId: number, prices: ListingPrice[]) => void;
  private readonly onError: (error: unknown) => void;
  private readonly timers = new Map<number, UserTimer>();

  constructor(options: PricingSchedulerOptions) {
    this.refreshMs = options.refreshMs ?? PRICING.PRICE_REFRESH_MS;
    this.rollAllForUser = options.rollAllForUser;
    this.onPrices = options.onPrices;
    this.onError =
      options.onError ??
      ((error) => {
        console.error('[pricing-scheduler] refresh failed', error);
      });
  }

  addConnection(userId: number): void {
    const existing = this.timers.get(userId);
    if (existing) {
      existing.connections += 1;
      return;
    }
    const timer = setInterval(() => {
      this.tick(userId);
    }, this.refreshMs);
    if (typeof timer === 'object' && timer !== null && 'unref' in timer) {
      (timer as { unref: () => void }).unref();
    }
    this.timers.set(userId, { timer, connections: 1 });
  }

  removeConnection(userId: number): void {
    const existing = this.timers.get(userId);
    if (!existing) {
      return;
    }
    existing.connections -= 1;
    if (existing.connections <= 0) {
      clearInterval(existing.timer);
      this.timers.delete(userId);
    }
  }

  stopAll(): void {
    for (const entry of this.timers.values()) {
      clearInterval(entry.timer);
    }
    this.timers.clear();
  }

  activeUserCount(): number {
    return this.timers.size;
  }

  private tick(userId: number): void {
    try {
      const prices = this.rollAllForUser(userId);
      if (prices.length > 0) {
        this.onPrices(userId, prices);
      }
    } catch (error) {
      this.onError(error);
    }
  }
}
