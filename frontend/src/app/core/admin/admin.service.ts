import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AdminShop, Shop, ShopPayload } from '../catalog/catalog.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  getShops(): Observable<AdminShop[]> {
    return this.http
      .get<{ shops: AdminShop[] }>('/api/admin/shops')
      .pipe(map((response) => response.shops));
  }

  updateShop(shopId: number, payload: Partial<ShopPayload>): Observable<Shop> {
    return this.http
      .patch<{ shop: Shop }>(`/api/admin/shops/${shopId}`, payload)
      .pipe(map((response) => response.shop));
  }

  deleteShop(shopId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/shops/${shopId}`);
  }
}
