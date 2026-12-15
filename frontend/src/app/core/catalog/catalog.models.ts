export const PLATFORMS = [
  'STEAM',
  'EPIC',
  'GOG',
  'PLAYSTATION',
  'XBOX',
  'NINTENDO',
  'OTHER',
] as const;

export type Platform = (typeof PLATFORMS)[number];

export const PLATFORM_LABELS: Record<Platform, string> = {
  STEAM: 'Steam',
  EPIC: 'Epic Games',
  GOG: 'GOG',
  PLAYSTATION: 'PlayStation',
  XBOX: 'Xbox',
  NINTENDO: 'Nintendo',
  OTHER: 'Other',
};

export interface Shop {
  id: number;
  ownerId: number;
  name: string;
  description: string;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSummary {
  id: number;
  name: string;
  logoUrl: string | null;
}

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

export interface PriceRoll extends PriceBreakdown {
  id: number;
  userId: number;
  listingId: number;
  pityBefore: number;
  pityAfter: number;
  forcedPity: boolean;
}

export interface Listing {
  id: number;
  shopId: number;
  title: string;
  platform: Platform;
  description: string;
  basePriceCents: number;
  stock: number;
  coverImageUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PricedListing extends Listing {
  price: PriceBreakdown;
}

export interface CatalogListing extends PricedListing {
  shop: ShopSummary;
}

export interface ShopDetail {
  shop: Shop;
  listings: PricedListing[];
}

export interface ListingDetailResponse {
  listing: CatalogListing;
  recentRolls: PriceRoll[];
}

export interface ShopOwnerSummary {
  id: number;
  username: string;
  email: string;
}

export interface AdminShop extends Shop {
  owner: ShopOwnerSummary;
}

export interface ShopPayload {
  name: string;
  description: string;
  isActive?: boolean;
}

export interface ListingPayload {
  title: string;
  platform: Platform;
  description: string;
  basePriceCents: number;
  stock: number;
  isActive?: boolean;
}

export interface CatalogListingFilters {
  search?: string;
  platform?: Platform;
  shopId?: number;
}
