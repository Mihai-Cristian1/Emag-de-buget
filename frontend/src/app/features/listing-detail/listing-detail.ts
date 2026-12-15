import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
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
    RouterLink,
    MatButtonModule,
    MatCardModule,
    MatProgressSpinnerModule,
    MoneyPipe,
  ],
  templateUrl: './listing-detail.html',
  styleUrl: './listing-detail.scss',
})
export class ListingDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(CatalogService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly pityThreshold = 10;
  protected readonly listing = signal<CatalogListing | null>(null);
  protected readonly recentRolls = signal<PriceRoll[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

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
  }

  protected reload(): void {
    this.loadListing();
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
        if (!silent) {
          this.loading.set(false);
          this.errorMessage.set(getApiErrorMessage(error, 'Unable to load listing.'));
        }
      },
    });
  }
}
