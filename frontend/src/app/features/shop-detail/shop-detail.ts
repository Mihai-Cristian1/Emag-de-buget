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

  private shopId: number | null = null;

  ngOnInit(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const shopId = rawId ? Number(rawId) : NaN;
    if (Number.isInteger(shopId) && shopId > 0) {
      this.shopId = shopId;
    }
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
    this.realtime.catalogUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.kind === 'listing' && event.deleted) {
          this.listings.update((current) => current.filter((listing) => listing.id !== event.id));
          return;
        }
        if (event.kind === 'shop' && event.id === this.shopId && event.deleted) {
          this.shop.set(null);
          this.listings.set([]);
          this.errorMessage.set('This shop is no longer available.');
          return;
        }
        if (
          (event.kind === 'shop' && event.id === this.shopId) ||
          event.kind === 'listing'
        ) {
          this.loadShop(true);
        }
      });
  }

  protected reload(): void {
    this.loadShop();
  }

  private loadShop(silent = false): void {
    if (this.shopId === null) {
      this.loading.set(false);
      this.errorMessage.set('Invalid shop id.');
      return;
    }

    if (!silent) {
      this.loading.set(true);
      this.errorMessage.set(null);
    }
    this.catalogService.getShop(this.shopId).subscribe({
      next: (response) => {
        this.shop.set(response.shop);
        this.listings.set(this.attachShop(response.shop, response.listings));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (silent) {
          return;
        }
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
