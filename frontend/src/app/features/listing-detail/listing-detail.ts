import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
import { CartService } from '../../core/cart/cart.service';
import {
  CatalogListing,
  PLATFORM_LABELS,
  PriceRoll,
} from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-listing-detail',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MoneyPipe,
  ],
  templateUrl: './listing-detail.html',
  styleUrl: './listing-detail.scss',
})
export class ListingDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(CatalogService);
  private readonly cartService = inject(CartService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly pityThreshold = 10;
  protected readonly listing = signal<CatalogListing | null>(null);
  protected readonly recentRolls = signal<PriceRoll[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly quantityControl = this.formBuilder.control(1, [
    Validators.required,
    Validators.min(1),
  ]);
  protected readonly adding = signal(false);
  protected readonly cartMessage = signal<string | null>(null);
  protected readonly cartError = signal<string | null>(null);

  private listingId: number | null = null;

  ngOnInit(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const listingId = rawId ? Number(rawId) : NaN;
    if (!Number.isInteger(listingId) || listingId <= 0) {
      this.loading.set(false);
      this.errorMessage.set('Invalid listing id.');
      return;
    }
    this.listingId = listingId;
    this.loadListing();
    this.realtime.priceUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        const current = this.listing();
        if (!current || current.id !== event.listingId) {
          return;
        }
        this.listing.set({ ...current, price: event.price });
        this.loadListing(true);
      });
    this.realtime.stockUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        this.listing.update((current) =>
          current && current.id === event.listingId
            ? { ...current, stock: event.stock }
            : current,
        );
      });
    this.realtime.catalogUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.kind === 'listing' && event.id !== this.listingId) {
          return;
        }
        if (event.kind === 'listing' && event.deleted) {
          this.listing.set(null);
          this.recentRolls.set([]);
          this.errorMessage.set('This listing is no longer available.');
          this.loading.set(false);
          return;
        }
        this.loadListing(true);
      });
  }

  protected reload(): void {
    this.loadListing();
  }

  protected addToCart(): void {
    const listing = this.listing();
    if (!listing || this.adding()) {
      return;
    }
    const quantity = this.quantityControl.value;
    if (!Number.isInteger(quantity) || quantity < 1) {
      this.cartError.set('Choose a valid quantity.');
      return;
    }
    if (quantity > listing.stock) {
      this.cartError.set('Quantity exceeds available stock.');
      return;
    }

    this.adding.set(true);
    this.cartMessage.set(null);
    this.cartError.set(null);
    this.cartService.addItem(listing.id, quantity).subscribe({
      next: () => {
        this.adding.set(false);
        this.cartMessage.set('Added to your cart.');
      },
      error: (error: unknown) => {
        this.adding.set(false);
        this.cartError.set(getApiErrorMessage(error, 'Unable to add this item to your cart.'));
      },
    });
  }

  protected marginLabel(rate: number): string {
    const percent = Math.round(rate * 100);
    return percent > 0 ? `+${percent}%` : `${percent}%`;
  }

  protected luckPercent(factor: number): number {
    return Math.round(Math.min(1, Math.max(0, factor)) * 100);
  }

  private loadListing(silent = false): void {
    if (this.listingId === null) {
      return;
    }
    if (!silent) {
      this.loading.set(true);
      this.errorMessage.set(null);
    }
    this.catalogService.getListing(this.listingId).subscribe({
      next: (response) => {
        this.listing.set(response.listing);
        this.recentRolls.set(response.recentRolls);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (silent) {
          this.listing.set(null);
          this.recentRolls.set([]);
          this.loading.set(false);
          this.errorMessage.set(getApiErrorMessage(error, 'Unable to load listing.'));
          return;
        }
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load listing.'));
      },
    });
  }
}
