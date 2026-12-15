import { Injectable, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { ApprovalStatus, Role } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';
import { PriceBreakdown } from '../catalog/catalog.models';
import { OrderUpdatedEvent } from '../orders/order.models';

export interface PriceUpdatedEvent {
  listingId: number;
  price: PriceBreakdown;
}

export interface StockUpdatedEvent {
  listingId: number;
  stock: number;
}

export interface CatalogUpdatedEvent {
  kind: 'listing' | 'shop';
  id: number;
  deleted: boolean;
}

export interface UserUpdatedEvent {
  userId: number;
  deleted?: boolean;
  approvalStatus?: ApprovalStatus;
  isActive?: boolean;
  role?: Role;
}

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;
  private currentToken: string | null = null;
  private readonly priceUpdatedSubject = new Subject<PriceUpdatedEvent>();
  private readonly stockUpdatedSubject = new Subject<StockUpdatedEvent>();
  private readonly orderUpdatedSubject = new Subject<OrderUpdatedEvent>();
  private readonly catalogUpdatedSubject = new Subject<CatalogUpdatedEvent>();
  private readonly userUpdatedSubject = new Subject<UserUpdatedEvent>();

  readonly priceUpdated$: Observable<PriceUpdatedEvent> =
    this.priceUpdatedSubject.asObservable();
  readonly stockUpdated$: Observable<StockUpdatedEvent> =
    this.stockUpdatedSubject.asObservable();
  readonly orderUpdated$: Observable<OrderUpdatedEvent> =
    this.orderUpdatedSubject.asObservable();
  readonly catalogUpdated$: Observable<CatalogUpdatedEvent> =
    this.catalogUpdatedSubject.asObservable();
  readonly userUpdated$: Observable<UserUpdatedEvent> =
    this.userUpdatedSubject.asObservable();

  connect(): void {
    const token = this.auth.getToken();
    if (!token) {
      this.disconnect();
      return;
    }
    if (this.socket && this.currentToken === token) {
      return;
    }

    this.disconnect();
    this.currentToken = token;
    this.socket = io({
      auth: { token },
      autoConnect: true,
      reconnection: true,
    });
    this.socket.on('price:updated', (event: PriceUpdatedEvent) => {
      this.priceUpdatedSubject.next(event);
    });
    this.socket.on('stock:updated', (event: StockUpdatedEvent) => {
      this.stockUpdatedSubject.next(event);
    });
    this.socket.on('order:updated', (event: OrderUpdatedEvent) => {
      this.orderUpdatedSubject.next(event);
    });
    this.socket.on(
      'listing:updated',
      (event: { listingId: number; deleted?: boolean }) => {
        this.catalogUpdatedSubject.next({
          kind: 'listing',
          id: event.listingId,
          deleted: event.deleted === true,
        });
      },
    );
    this.socket.on('shop:updated', (event: { shopId: number; deleted?: boolean }) => {
      this.catalogUpdatedSubject.next({
        kind: 'shop',
        id: event.shopId,
        deleted: event.deleted === true,
      });
    });
    this.socket.on('user:updated', (event: UserUpdatedEvent) => {
      this.userUpdatedSubject.next(event);
    });
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.removeAllListeners();
      this.socket.disconnect();
      this.socket = null;
    }
    this.currentToken = null;
  }
}
