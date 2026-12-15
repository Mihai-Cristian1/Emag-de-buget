import type { ApprovalStatus, Role } from '../types/domain';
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

export interface ListingUpdatedPayload {
  listingId: number;
  deleted?: boolean;
}

export interface ShopUpdatedPayload {
  shopId: number;
  deleted?: boolean;
}

export interface UserUpdatedPayload {
  userId: number;
  deleted?: boolean;
  approvalStatus?: ApprovalStatus;
  isActive?: boolean;
  role?: Role;
}

type OrderUpdatedListener = (payload: OrderUpdatedPayload) => void;
type StockUpdatedListener = (payload: StockUpdatedPayload) => void;
type ListingUpdatedListener = (payload: ListingUpdatedPayload) => void;
type ShopUpdatedListener = (payload: ShopUpdatedPayload) => void;
type UserUpdatedListener = (payload: UserUpdatedPayload) => void;

export class RealtimeBus {
  private readonly orderUpdatedListeners = new Set<OrderUpdatedListener>();
  private readonly stockUpdatedListeners = new Set<StockUpdatedListener>();
  private readonly listingUpdatedListeners = new Set<ListingUpdatedListener>();
  private readonly shopUpdatedListeners = new Set<ShopUpdatedListener>();
  private readonly userUpdatedListeners = new Set<UserUpdatedListener>();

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

  onListingUpdated(listener: ListingUpdatedListener): () => void {
    this.listingUpdatedListeners.add(listener);
    return () => this.listingUpdatedListeners.delete(listener);
  }

  emitListingUpdated(payload: ListingUpdatedPayload): void {
    for (const listener of this.listingUpdatedListeners) {
      listener(payload);
    }
  }

  onShopUpdated(listener: ShopUpdatedListener): () => void {
    this.shopUpdatedListeners.add(listener);
    return () => this.shopUpdatedListeners.delete(listener);
  }

  emitShopUpdated(payload: ShopUpdatedPayload): void {
    for (const listener of this.shopUpdatedListeners) {
      listener(payload);
    }
  }

  onUserUpdated(listener: UserUpdatedListener): () => void {
    this.userUpdatedListeners.add(listener);
    return () => this.userUpdatedListeners.delete(listener);
  }

  emitUserUpdated(payload: UserUpdatedPayload): void {
    for (const listener of this.userUpdatedListeners) {
      listener(payload);
    }
  }
}
