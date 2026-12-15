import { Injectable, inject } from '@angular/core';
import { Observable, Subject } from 'rxjs';
import { io, Socket } from 'socket.io-client';
import { AuthService } from '../auth/auth.service';
import { PriceBreakdown } from '../catalog/catalog.models';

export interface PriceUpdatedEvent {
  listingId: number;
  price: PriceBreakdown;
}

@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private readonly auth = inject(AuthService);
  private socket: Socket | null = null;
  private currentToken: string | null = null;
  private readonly priceUpdatedSubject = new Subject<PriceUpdatedEvent>();

  readonly priceUpdated$: Observable<PriceUpdatedEvent> =
    this.priceUpdatedSubject.asObservable();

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
