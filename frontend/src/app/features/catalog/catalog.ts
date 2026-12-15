import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { getApiErrorMessage } from '../../core/api/api-error';
import {
  CatalogListing,
  CatalogListingFilters,
  PLATFORM_LABELS,
  PLATFORMS,
  Platform,
  Shop,
} from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { ListingCard } from '../../shared/listing-card/listing-card';

@Component({
  selector: 'app-catalog',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    ListingCard,
  ],
  templateUrl: './catalog.html',
  styleUrl: './catalog.scss',
})
export class CatalogPage implements OnInit {
  private readonly catalogService = inject(CatalogService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly platforms = PLATFORMS;
  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly form = this.formBuilder.group({
    search: [''],
    platform: this.formBuilder.control<Platform | ''>(''),
    shopId: this.formBuilder.control<string>(''),
  });

  protected readonly shops = signal<Shop[]>([]);
  protected readonly listings = signal<CatalogListing[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  private activeFilters: CatalogListingFilters = {};

  ngOnInit(): void {
    this.loadShops();
    this.loadListings();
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
        if (event.kind === 'shop') {
          this.loadShops();
        }
        this.loadListings(true);
      });
  }

  protected applyFilters(): void {
    const { search, platform, shopId } = this.form.getRawValue();
    const filters: CatalogListingFilters = {};
    if (search.trim() !== '') {
      filters.search = search.trim();
    }
    if (platform !== '') {
      filters.platform = platform;
    }
    if (shopId !== '') {
      filters.shopId = Number(shopId);
    }
    this.activeFilters = filters;
    this.loadListings();
  }

  protected clearFilters(): void {
    this.form.reset({ search: '', platform: '', shopId: '' });
    this.activeFilters = {};
    this.loadListings();
  }

  protected reload(): void {
    this.loadListings();
  }

  private loadShops(): void {
    this.catalogService.getShops().subscribe({
      next: (shops) => this.shops.set(shops),
      error: () => this.shops.set([]),
    });
  }

  private loadListings(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.errorMessage.set(null);
    }
    this.catalogService.getListings(this.activeFilters).subscribe({
      next: (listings) => {
        this.listings.set(listings);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (silent) {
          return;
        }
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load listings.'));
      },
    });
  }
}
