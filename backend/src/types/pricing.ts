export interface PriceBreakdown {
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  luckFactor: number;
  pityCount: number;
  rolledAt: string;
}

export interface PriceRollRecord extends PriceBreakdown {
  id: number;
  userId: number;
  listingId: number;
  pityBefore: number;
  pityAfter: number;
  forcedPity: boolean;
}

export interface ListingPrice {
  listingId: number;
  price: PriceBreakdown;
}
