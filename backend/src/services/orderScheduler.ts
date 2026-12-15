import type { OrderDTO } from '../types/order';

export interface OrderSchedulerOptions {
  deliverDueOrders: (at?: Date) => OrderDTO[];
  pollMs?: number;
  now?: () => Date;
  onError?: (error: unknown) => void;
}

export class OrderScheduler {
  private readonly deliverDueOrders: (at?: Date) => OrderDTO[];
  private readonly pollMs: number;
  private readonly now: () => Date;
  private readonly onError: (error: unknown) => void;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(options: OrderSchedulerOptions) {
    this.deliverDueOrders = options.deliverDueOrders;
    this.pollMs = options.pollMs ?? 1_000;
    this.now = options.now ?? (() => new Date());
    this.onError =
      options.onError ??
      ((error) => {
        console.error('[order-scheduler] delivery sweep failed', error);
      });
  }

  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.sweep();
    this.timer = setInterval(() => {
      this.sweep();
    }, this.pollMs);
    if (typeof this.timer === 'object' && this.timer !== null && 'unref' in this.timer) {
      (this.timer as { unref: () => void }).unref();
    }
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  sweep(): void {
    try {
      this.deliverDueOrders(this.now());
    } catch (error) {
      this.onError(error);
    }
  }
}
