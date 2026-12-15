import type { OrderStatus } from '../types/order';

export interface OrderUpdatedPayload {
  orderId: number;
  userId: number;
  shopIds: number[];
  status: OrderStatus;
  deliversAt: string;
  deliveredAt: string | null;
}

export interface StockUpdatedPayload {
  listingId: number;
  stock: number;
}

type OrderUpdatedListener = (payload: OrderUpdatedPayload) => void;
type StockUpdatedListener = (payload: StockUpdatedPayload) => void;

export class RealtimeBus {
  private readonly orderUpdatedListeners = new Set<OrderUpdatedListener>();
  private readonly stockUpdatedListeners = new Set<StockUpdatedListener>();

  onOrderUpdated(listener: OrderUpdatedListener): () => void {
    this.orderUpdatedListeners.add(listener);
    return () => this.orderUpdatedListeners.delete(listener);
  }

  emitOrderUpdated(payload: OrderUpdatedPayload): void {
    for (const listener of this.orderUpdatedListeners) {
      listener(payload);
    }
  }

  onStockUpdated(listener: StockUpdatedListener): () => void {
    this.stockUpdatedListeners.add(listener);
    return () => this.stockUpdatedListeners.delete(listener);
  }

  emitStockUpdated(payload: StockUpdatedPayload): void {
    for (const listener of this.stockUpdatedListeners) {
      listener(payload);
    }
  }
}
