import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { AdminShop, Shop, ShopPayload } from '../catalog/catalog.models';
import { AdminUser, AdminUserUpdate, EmailRecord } from './admin.models';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  getUsers(): Observable<AdminUser[]> {
    return this.http
      .get<{ users: AdminUser[] }>('/api/admin/users')
      .pipe(map((response) => response.users));
  }

  updateUser(userId: number, payload: AdminUserUpdate): Observable<AdminUser> {
    return this.http
      .patch<{ user: AdminUser }>(`/api/admin/users/${userId}`, payload)
      .pipe(map((response) => response.user));
  }

  deleteUser(userId: number): Observable<void> {
    return this.http.delete<void>(`/api/admin/users/${userId}`);
  }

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

  getMailbox(): Observable<EmailRecord[]> {
    return this.http
      .get<{ emails: EmailRecord[] }>('/api/dev/mailbox')
      .pipe(map((response) => response.emails));
  }

  getEmail(emailId: number): Observable<EmailRecord> {
    return this.http
      .get<{ email: EmailRecord }>(`/api/dev/mailbox/${emailId}`)
      .pipe(map((response) => response.email));
  }
}
