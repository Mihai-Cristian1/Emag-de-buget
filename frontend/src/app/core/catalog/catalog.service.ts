import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import {
  CatalogListing,
  CatalogListingFilters,
  ListingDetailResponse,
  PriceRoll,
  Shop,
  ShopDetail,
} from './catalog.models';

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);

  getShops(): Observable<Shop[]> {
    return this.http
      .get<{ shops: Shop[] }>('/api/shops')
      .pipe(map((response) => response.shops));
  }

  getShop(shopId: number): Observable<ShopDetail> {
    return this.http.get<ShopDetail>(`/api/shops/${shopId}`);
  }

  getListings(filters: CatalogListingFilters = {}): Observable<CatalogListing[]> {
    let params = new HttpParams();
    if (filters.search && filters.search.trim() !== '') {
      params = params.set('search', filters.search.trim());
    }
    if (filters.platform) {
      params = params.set('platform', filters.platform);
    }
    if (filters.shopId !== undefined) {
      params = params.set('shopId', String(filters.shopId));
    }
    return this.http
      .get<{ listings: CatalogListing[] }>('/api/listings', { params })
      .pipe(map((response) => response.listings));
  }

  getListing(listingId: number): Observable<ListingDetailResponse> {
    return this.http.get<ListingDetailResponse>(`/api/listings/${listingId}`);
  }

  getPriceHistory(listingId: number): Observable<PriceRoll[]> {
    return this.http
      .get<{ rolls: PriceRoll[] }>(`/api/listings/${listingId}/price-history`)
      .pipe(map((response) => response.rolls));
  }
}
