export type Role = 'CUSTOMER' | 'VENDOR' | 'ADMIN';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface UserDTO {
  id: number;
  username: string;
  email: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AuthenticatedUser = UserDTO;

import type { PriceBreakdown } from './pricing';

export interface LuckSummary {
  accumulatedActiveSeconds: number;
  luckFactor: number;
  lastAccessAt: string;
}

export type Platform =
  | 'STEAM'
  | 'EPIC'
  | 'GOG'
  | 'PLAYSTATION'
  | 'XBOX'
  | 'NINTENDO'
  | 'OTHER';

export interface ShopDTO {
  id: number;
  ownerId: number;
  name: string;
  description: string;
  logoUrl: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ShopOwnerSummary {
  id: number;
  username: string;
  email: string;
}

export interface AdminShopDTO extends ShopDTO {
  owner: ShopOwnerSummary;
}

export interface AdminUserDTO extends UserDTO {
  luck: LuckSummary;
}

export interface ListingDTO {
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

export interface ShopSummary {
  id: number;
  name: string;
  logoUrl: string | null;
}

export interface CatalogListingDTO extends ListingDTO {
  shop: ShopSummary;
}

export interface PricedListingDTO extends ListingDTO {
  price: PriceBreakdown;
}

export interface PricedCatalogListingDTO extends CatalogListingDTO {
  price: PriceBreakdown;
}
