import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import { Listing, ListingPayload, Shop, ShopPayload } from '../catalog/catalog.models';
import { Order } from '../orders/order.models';

@Injectable({ providedIn: 'root' })
export class VendorService {
  private readonly http = inject(HttpClient);

  getMyShop(): Observable<Shop | null> {
    return this.http
      .get<{ shop: Shop | null }>('/api/vendor/shop')
      .pipe(map((response) => response.shop));
  }

  createShop(payload: ShopPayload): Observable<Shop> {
    return this.http
      .post<{ shop: Shop }>('/api/vendor/shop', payload)
      .pipe(map((response) => response.shop));
  }

  updateShop(payload: ShopPayload): Observable<Shop> {
    return this.http
      .patch<{ shop: Shop }>('/api/vendor/shop', payload)
      .pipe(map((response) => response.shop));
  }

  uploadShopLogo(file: File): Observable<Shop> {
    return this.http
      .post<{ shop: Shop }>('/api/vendor/shop/logo', this.toFormData(file))
      .pipe(map((response) => response.shop));
  }

  getMyListings(): Observable<Listing[]> {
    return this.http
      .get<{ listings: Listing[] }>('/api/vendor/listings')
      .pipe(map((response) => response.listings));
  }

  createListing(payload: ListingPayload): Observable<Listing> {
    return this.http
      .post<{ listing: Listing }>('/api/vendor/listings', payload)
      .pipe(map((response) => response.listing));
  }

  updateListing(listingId: number, payload: Partial<ListingPayload>): Observable<Listing> {
    return this.http
      .patch<{ listing: Listing }>(`/api/vendor/listings/${listingId}`, payload)
      .pipe(map((response) => response.listing));
  }

  deleteListing(listingId: number): Observable<void> {
    return this.http.delete<void>(`/api/vendor/listings/${listingId}`);
  }

  uploadListingCover(listingId: number, file: File): Observable<Listing> {
    return this.http
      .post<{ listing: Listing }>(`/api/vendor/listings/${listingId}/cover`, this.toFormData(file))
      .pipe(map((response) => response.listing));
  }

  getOrders(): Observable<Order[]> {
    return this.http
      .get<{ orders: Order[] }>('/api/vendor/orders')
      .pipe(map((response) => response.orders));
  }

  private toFormData(file: File): FormData {
    const formData = new FormData();
    formData.append('file', file);
    return formData;
  }
}
