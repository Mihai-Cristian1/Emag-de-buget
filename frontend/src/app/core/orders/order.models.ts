import { Platform } from '../catalog/catalog.models';

export type OrderStatus = 'PENDING' | 'DELIVERED' | 'CANCELLED';

export interface OrderItem {
  id: number;
  orderId: number;
  listingId: number | null;
  shopId: number | null;
  shopName: string;
  titleSnapshot: string;
  platformSnapshot: Platform;
  quantity: number;
  basePriceCents: number;
  taxCents: number;
  marginRate: number;
  marginCents: number;
  finalPriceCents: number;
  itemTotalCents: number;
  keys: string[];
}

export interface Order {
  id: number;
  userId: number;
  status: OrderStatus;
  subtotalCents: number;
  taxCents: number;
  marginCents: number;
  totalCents: number;
  createdAt: string;
  paidAt: string;
  deliversAt: string;
  deliveredAt: string | null;
  items: OrderItem[];
}

export interface OrderUpdatedEvent {
  orderId: number;
  status: OrderStatus;
  deliversAt: string;
  deliveredAt: string | null;
}
