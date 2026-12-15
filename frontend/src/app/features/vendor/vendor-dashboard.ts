import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { getApiErrorMessage } from '../../core/api/api-error';
import {
  Listing,
  ListingPayload,
  PLATFORM_LABELS,
  PLATFORMS,
  Platform,
  Shop,
  ShopPayload,
} from '../../core/catalog/catalog.models';
import { Order } from '../../core/orders/order.models';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { VendorService } from '../../core/vendor/vendor.service';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-vendor-dashboard',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
    MoneyPipe,
  ],
  templateUrl: './vendor-dashboard.html',
  styleUrl: './vendor-dashboard.scss',
})
export class VendorDashboardPage implements OnInit {
  private readonly vendorService = inject(VendorService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly platforms = PLATFORMS;
  protected readonly platformLabels = PLATFORM_LABELS;

  protected readonly shop = signal<Shop | null>(null);
  protected readonly shopLoading = signal(true);
  protected readonly shopSaving = signal(false);
  protected readonly shopError = signal<string | null>(null);
  protected readonly logoUploading = signal(false);
  protected readonly logoError = signal<string | null>(null);
  protected readonly shopForm = this.formBuilder.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(500)]],
    isActive: [true],
  });

  protected readonly listings = signal<Listing[]>([]);
  protected readonly listingsLoading = signal(true);
  protected readonly listingsError = signal<string | null>(null);
  protected readonly editingListingId = signal<number | null>(null);
  protected readonly listingSaving = signal(false);
  protected readonly listingFormError = signal<string | null>(null);
  protected readonly coverUploadingId = signal<number | null>(null);
  protected readonly coverError = signal<string | null>(null);
  protected readonly vendorOrders = signal<Order[]>([]);
  protected readonly ordersLoading = signal(true);
  protected readonly ordersError = signal<string | null>(null);
  protected readonly listingForm = this.formBuilder.group({
    title: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(120)]],
    platform: this.formBuilder.control<Platform>('STEAM', [Validators.required]),
    description: ['', [Validators.maxLength(1000)]],
    basePriceEuro: [0, [Validators.required, Validators.min(0.01)]],
    stock: [0, [Validators.required, Validators.min(0)]],
    isActive: [true],
  });

  ngOnInit(): void {
    this.loadShop();
    this.loadListings();
    this.loadOrders();
    this.realtime.orderUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        this.vendorOrders.update((current) =>
          current.map((order) =>
            order.id === event.orderId
              ? {
                  ...order,
                  status: event.status,
                  deliversAt: event.deliversAt,
                  deliveredAt: event.deliveredAt,
                }
              : order,
          ),
        );
      });
  }

  protected reloadShop(): void {
    this.loadShop();
  }

  protected reloadListings(): void {
    this.loadListings();
  }

  protected reloadOrders(): void {
    this.loadOrders();
  }

  protected saveShop(): void {
    if (this.shopForm.invalid) {
      this.shopForm.markAllAsTouched();
      return;
    }
    if (this.shopSaving()) {
      return;
    }

    const payload: ShopPayload = this.shopForm.getRawValue();
    this.shopSaving.set(true);
    this.shopError.set(null);
    const request$ = this.shop()
      ? this.vendorService.updateShop(payload)
      : this.vendorService.createShop(payload);

    request$.subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.shopForm.patchValue({
          name: shop.name,
          description: shop.description,
          isActive: shop.isActive,
        });
        this.shopSaving.set(false);
      },
      error: (error: unknown) => {
        this.shopSaving.set(false);
        this.shopError.set(getApiErrorMessage(error, 'Unable to save shop.'));
      },
    });
  }

  protected onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.logoUploading()) {
      return;
    }

    this.logoUploading.set(true);
    this.logoError.set(null);
    this.vendorService.uploadShopLogo(file).subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.logoUploading.set(false);
      },
      error: (error: unknown) => {
        this.logoUploading.set(false);
        this.logoError.set(getApiErrorMessage(error, 'Logo upload failed.'));
      },
    });
  }

  protected startCreateListing(): void {
    this.editingListingId.set(null);
    this.listingFormError.set(null);
    this.listingForm.reset({
      title: '',
      platform: 'STEAM',
      description: '',
      basePriceEuro: 0,
      stock: 0,
      isActive: true,
    });
  }

  protected startEditListing(listing: Listing): void {
    this.editingListingId.set(listing.id);
    this.listingFormError.set(null);
    this.listingForm.patchValue({
      title: listing.title,
      platform: listing.platform,
      description: listing.description,
      basePriceEuro: listing.basePriceCents / 100,
      stock: listing.stock,
      isActive: listing.isActive,
    });
  }

  protected submitListing(): void {
    if (this.listingForm.invalid) {
      this.listingForm.markAllAsTouched();
      return;
    }
    if (this.listingSaving()) {
      return;
    }

    const raw = this.listingForm.getRawValue();
    const basePriceCents = Math.round(raw.basePriceEuro * 100);
    if (!Number.isFinite(raw.basePriceEuro) || basePriceCents < 1) {
      this.listingFormError.set('Base price must be at least €0.01.');
      return;
    }
    if (!Number.isInteger(raw.stock) || raw.stock < 0) {
      this.listingFormError.set('Stock must be a whole number of zero or more.');
      return;
    }

    const payload: ListingPayload = {
      title: raw.title,
      platform: raw.platform,
      description: raw.description,
      basePriceCents,
      stock: raw.stock,
      isActive: raw.isActive,
    };

    this.listingSaving.set(true);
    this.listingFormError.set(null);
    const editingId = this.editingListingId();
    const request$ =
      editingId === null
        ? this.vendorService.createListing(payload)
        : this.vendorService.updateListing(editingId, payload);

    request$.subscribe({
      next: (saved) => {
        this.listings.update((current) => {
          if (editingId === null) {
            return [saved, ...current];
          }
          return current.map((item) => (item.id === saved.id ? saved : item));
        });
        this.listingSaving.set(false);
        this.startCreateListing();
      },
      error: (error: unknown) => {
        this.listingSaving.set(false);
        this.listingFormError.set(getApiErrorMessage(error, 'Unable to save listing.'));
      },
    });
  }

  protected deleteListing(listing: Listing): void {
    if (!window.confirm(`Delete listing "${listing.title}"?`)) {
      return;
    }
    this.listingsError.set(null);
    this.vendorService.deleteListing(listing.id).subscribe({
      next: () => {
        this.listings.update((current) => current.filter((item) => item.id !== listing.id));
        if (this.editingListingId() === listing.id) {
          this.startCreateListing();
        }
      },
      error: (error: unknown) => {
        this.listingsError.set(getApiErrorMessage(error, 'Unable to delete listing.'));
      },
    });
  }

  protected onCoverSelected(event: Event, listing: Listing): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.coverUploadingId() !== null) {
      return;
    }

    this.coverUploadingId.set(listing.id);
    this.coverError.set(null);
    this.vendorService.uploadListingCover(listing.id, file).subscribe({
      next: (updated) => {
        this.listings.update((current) =>
          current.map((item) => (item.id === updated.id ? updated : item)),
        );
        this.coverUploadingId.set(null);
      },
      error: (error: unknown) => {
        this.coverUploadingId.set(null);
        this.coverError.set(getApiErrorMessage(error, 'Cover upload failed.'));
      },
    });
  }

  private loadShop(): void {
    this.shopLoading.set(true);
    this.shopError.set(null);
    this.vendorService.getMyShop().subscribe({
      next: (shop) => {
        this.shop.set(shop);
        this.shopForm.patchValue({
          name: shop?.name ?? '',
          description: shop?.description ?? '',
          isActive: shop?.isActive ?? true,
        });
        this.shopLoading.set(false);
      },
      error: (error: unknown) => {
        this.shopLoading.set(false);
        this.shopError.set(getApiErrorMessage(error, 'Unable to load your shop.'));
      },
    });
  }

  private loadListings(): void {
    this.listingsLoading.set(true);
    this.listingsError.set(null);
    this.vendorService.getMyListings().subscribe({
      next: (listings) => {
        this.listings.set(listings);
        this.listingsLoading.set(false);
      },
      error: (error: unknown) => {
        this.listingsLoading.set(false);
        this.listingsError.set(getApiErrorMessage(error, 'Unable to load your listings.'));
      },
    });
  }

  private loadOrders(): void {
    this.ordersLoading.set(true);
    this.ordersError.set(null);
    this.vendorService.getOrders().subscribe({
      next: (orders) => {
        this.vendorOrders.set(orders);
        this.ordersLoading.set(false);
      },
      error: (error: unknown) => {
        this.ordersLoading.set(false);
        this.ordersError.set(getApiErrorMessage(error, 'Unable to load your orders.'));
      },
    });
  }
}
