import type { Platform } from './domain';

export interface CartListingSummary {
  id: number;
  title: string;
  platform: Platform;
  coverImageUrl: string | null;
  stock: number;
  isActive: boolean;
  shopId: number;
  shopName: string;
  shopIsActive: boolean;
}

export interface CartItemDTO {
  id: number;
  listingId: number;
  quantity: number;
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  lockedAt: string;
  lockedUntil: string;
  expired: boolean;
  lineTotalCents: number;
  listing: CartListingSummary;
}

export interface CartTotals {
  subtotalCents: number;
  taxCents: number;
  marginCents: number;
  totalCents: number;
}

export interface CartView {
  items: CartItemDTO[];
  totals: CartTotals;
}
