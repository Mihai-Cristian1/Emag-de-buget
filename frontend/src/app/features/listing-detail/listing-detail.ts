import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
import {
  CatalogListing,
  PLATFORM_LABELS,
} from '../../core/catalog/catalog.models';
import { CatalogService } from '../../core/catalog/catalog.service';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-listing-detail',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatProgressSpinnerModule, MoneyPipe],
  templateUrl: './listing-detail.html',
  styleUrl: './listing-detail.scss',
})
export class ListingDetailPage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly catalogService = inject(CatalogService);

  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly listing = signal<CatalogListing | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadListing();
  }

  protected reload(): void {
    this.loadListing();
  }

  private loadListing(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const listingId = rawId ? Number(rawId) : NaN;
    if (!Number.isInteger(listingId) || listingId <= 0) {
      this.loading.set(false);
      this.errorMessage.set('Invalid listing id.');
      return;
    }

    this.loading.set(true);
    this.errorMessage.set(null);
    this.catalogService.getListing(listingId).subscribe({
      next: (listing) => {
        this.listing.set(listing);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load listing.'));
      },
    });
  }
}
