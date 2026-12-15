import { Injectable, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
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

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;
  private currentToken: string | null = null;
  private readonly priceUpdatedSubject = new Subject<PriceUpdatedEvent>();
  private readonly stockUpdatedSubject = new Subject<StockUpdatedEvent>();
  private readonly orderUpdatedSubject = new Subject<OrderUpdatedEvent>();

  readonly priceUpdated$: Observable<PriceUpdatedEvent> =
    this.priceUpdatedSubject.asObservable();
  readonly stockUpdated$: Observable<StockUpdatedEvent> =
    this.stockUpdatedSubject.asObservable();
  readonly orderUpdated$: Observable<OrderUpdatedEvent> =
    this.orderUpdatedSubject.asObservable();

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
