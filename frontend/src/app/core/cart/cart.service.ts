import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { CartView } from './cart.models';

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly http = inject(HttpClient);

  getCart(): Observable<CartView> {
    return this.http
      .get<{ cart: CartView }>('/api/cart')
      .pipe(map((response) => response.cart));
  }

  addItem(listingId: number, quantity: number): Observable<CartView> {
    return this.http
      .post<{ cart: CartView }>('/api/cart/items', { listingId, quantity })
      .pipe(map((response) => response.cart));
  }

  updateQuantity(itemId: number, quantity: number): Observable<CartView> {
    return this.http
      .patch<{ cart: CartView }>(`/api/cart/items/${itemId}`, { quantity })
      .pipe(map((response) => response.cart));
  }

  removeItem(itemId: number): Observable<CartView> {
    return this.http
      .delete<{ cart: CartView }>(`/api/cart/items/${itemId}`)
      .pipe(map((response) => response.cart));
  }

  refreshItem(itemId: number): Observable<CartView> {
    return this.http
      .post<{ cart: CartView }>(`/api/cart/items/${itemId}/refresh`, {})
      .pipe(map((response) => response.cart));
  }
}
