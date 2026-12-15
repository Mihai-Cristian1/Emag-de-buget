import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Order } from './order.models';

@Injectable({ providedIn: 'root' })
export class OrdersService {
  private readonly http = inject(HttpClient);

  checkout(): Observable<Order> {
    return this.http
      .post<{ order: Order }>('/api/orders/checkout', {})
      .pipe(map((response) => response.order));
  }

  getOrders(): Observable<Order[]> {
    return this.http
      .get<{ orders: Order[] }>('/api/orders')
      .pipe(map((response) => response.orders));
  }

  getOrder(orderId: number): Observable<Order> {
    return this.http
      .get<{ order: Order }>(`/api/orders/${orderId}`)
      .pipe(map((response) => response.order));
  }
}
