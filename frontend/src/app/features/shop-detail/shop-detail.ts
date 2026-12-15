import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
import {
  CatalogListing,
  PricedListing,
  Shop,
} from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { ListingCard } from '../../shared/listing-card/listing-card';

@Component({
  selector: 'app-shop-detail',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatProgressSpinnerModule, ListingCard],
  templateUrl: './shop-detail.html',
  styleUrl: './shop-detail.scss',
})
export class ShopDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(CatalogService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly shop = signal<Shop | null>(null);
  protected readonly listings = signal<CatalogListing[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadShop();
    this.realtime.priceUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        this.listings.update((current) =>
          current.map((listing) =>
            listing.id === event.listingId ? { ...listing, price: event.price } : listing,
          ),
        );
      });
    this.realtime.stockUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        this.listings.update((current) =>
          current.map((listing) =>
            listing.id === event.listingId ? { ...listing, stock: event.stock } : listing,
          ),
        );
      });
  }

  protected reload(): void {
    this.loadShop();
  }

  private loadShop(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const shopId = rawId ? Number(rawId) : NaN;
    if (!Number.isInteger(shopId) || shopId <= 0) {
      this.loading.set(false);
      this.errorMessage.set('Invalid shop id.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.catalogService.getShop(shopId).subscribe({
      next: (response) => {
        this.shop.set(response.shop);
        this.listings.set(this.attachShop(response.shop, response.listings));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load shop.'));
      },
    });
  }

  private attachShop(shop: Shop, listings: PricedListing[]): CatalogListing[] {
    const summary = { id: shop.id, name: shop.name, logoUrl: shop.logoUrl };
    return listings.map((listing) => ({ ...listing, shop: summary }));
  }
}
