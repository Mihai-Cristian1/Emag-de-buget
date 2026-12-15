import { Component, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { RouterLink } from '@angular/router';
import { CatalogListing, PLATFORM_LABELS } from '../../core/catalog/catalog.models';
import { MoneyPipe } from '../money.pipe';

@Component({
  selector: 'app-listing-card',
  imports: [RouterLink, MatCardModule, MatButtonModule, MoneyPipe],
  templateUrl: './listing-card.html',
  styleUrl: './listing-card.scss',
})
export class ListingCard {
  readonly listing = input.required<CatalogListing>();
  protected readonly platformLabels = PLATFORM_LABELS;

  protected marginLabel(rate: number): string {
    const percent = Math.round(rate * 100);
    return percent > 0 ? `+${percent}%` : `${percent}%`;
  }
}
