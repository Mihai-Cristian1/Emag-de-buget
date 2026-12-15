import type { Db } from '../db/connection';
import type { Platform } from '../types/domain';
import type { OrderDTO, OrderItemDTO, OrderStatus } from '../types/order';

interface OrderRow {
  id: number;
  user_id: number;
  status: OrderStatus;
  subtotal_cents: number;
  tax_cents: number;
  margin_cents: number;
  total_cents: number;
  created_at: string;
  paid_at: string;
  delivers_at: string;
  delivered_at: string | null;
}

interface OrderItemRow {
  id: number;
  order_id: number;
  listing_id: number | null;
  shop_id: number | null;
  shop_name: string;
  title_snapshot: string;
  platform_snapshot: Platform;
  quantity: number;
  base_price_cents: number;
  tax_cents: number;
  margin_rate: number;
  margin_cents: number;
  final_price_cents: number;
  item_total_cents: number;
}

interface OrderKeyRow {
  order_item_id: number;
  key_code: string;
}

export interface CreateOrderInput {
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
}

export interface CreateOrderItemInput {
  orderId: number;
  listingId: number;
  shopId: number;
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
}

export interface DueOrderRecord {
  id: number;
  userId: number;
  status: OrderStatus;
  deliversAt: string;
}

function mapOrderRow(row: OrderRow): Omit<OrderDTO, 'items'> {
  return {
    id: row.id,
    userId: row.user_id,
    status: row.status,
    subtotalCents: row.subtotal_cents,
    taxCents: row.tax_cents,
    marginCents: row.margin_cents,
    totalCents: row.total_cents,
    createdAt: row.created_at,
    paidAt: row.paid_at,
    deliversAt: row.delivers_at,
    deliveredAt: row.delivered_at,
  };
}

export class OrderRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  createOrder(input: CreateOrderInput): number {
    const result = this.db
      .prepare(
        `INSERT INTO orders
           (user_id, status, subtotal_cents, tax_cents, margin_cents, total_cents,
            created_at, paid_at, delivers_at, delivered_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.userId,
        input.status,
        input.subtotalCents,
        input.taxCents,
        input.marginCents,
        input.totalCents,
        input.createdAt,
        input.paidAt,
        input.deliversAt,
        input.deliveredAt,
      );
    return Number(result.lastInsertRowid);
  }

  insertOrderItem(input: CreateOrderItemInput): number {
    const result = this.db
      .prepare(
        `INSERT INTO order_items
           (order_id, listing_id, shop_id, shop_name, title_snapshot, platform_snapshot,
            quantity, base_price_cents, tax_cents, margin_rate, margin_cents,
            final_price_cents, item_total_cents)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.orderId,
        input.listingId,
        input.shopId,
        input.shopName,
        input.titleSnapshot,
        input.platformSnapshot,
        input.quantity,
        input.basePriceCents,
        input.taxCents,
        input.marginRate,
        input.marginCents,
        input.finalPriceCents,
        input.itemTotalCents,
      );
    return Number(result.lastInsertRowid);
  }

  keyExists(keyCode: string): boolean {
    const row = this.db
      .prepare('SELECT 1 AS present FROM order_item_keys WHERE key_code = ? LIMIT 1')
      .get(keyCode) as { present: number } | undefined;
    return row !== undefined;
  }

  insertOrderKey(orderItemId: number, keyCode: string, createdAt: string): void {
    this.db
      .prepare(
        `INSERT INTO order_item_keys (order_item_id, key_code, created_at)
         VALUES (?, ?, ?)`,
      )
      .run(orderItemId, keyCode, createdAt);
  }

  findById(id: number): OrderDTO | null {
    const row = this.db.prepare('SELECT * FROM orders WHERE id = ?').get(id) as
      | OrderRow
      | undefined;
    if (!row) {
      return null;
    }

    const itemRows = this.db
      .prepare('SELECT * FROM order_items WHERE order_id = ? ORDER BY id ASC')
      .all(id) as OrderItemRow[];
    const keyRows = this.db
      .prepare(
        `SELECT k.order_item_id, k.key_code
         FROM order_item_keys k
         JOIN order_items oi ON oi.id = k.order_item_id
         WHERE oi.order_id = ?
         ORDER BY k.id ASC`,
      )
      .all(id) as OrderKeyRow[];

    const keysByItem = new Map<number, string[]>();
    for (const keyRow of keyRows) {
      const existing = keysByItem.get(keyRow.order_item_id) ?? [];
      existing.push(keyRow.key_code);
      keysByItem.set(keyRow.order_item_id, existing);
    }

    const items: OrderItemDTO[] = itemRows.map((item) => ({
      id: item.id,
      orderId: item.order_id,
      listingId: item.listing_id,
      shopId: item.shop_id,
      shopName: item.shop_name,
      titleSnapshot: item.title_snapshot,
      platformSnapshot: item.platform_snapshot,
      quantity: item.quantity,
      basePriceCents: item.base_price_cents,
      taxCents: item.tax_cents,
      marginRate: item.margin_rate,
      marginCents: item.margin_cents,
      finalPriceCents: item.final_price_cents,
      itemTotalCents: item.item_total_cents,
      keys: keysByItem.get(item.id) ?? [],
    }));

    return {
      ...mapOrderRow(row),
      items,
    };
  }

  listByUserId(userId: number): OrderDTO[] {
    const ids = this.db
      .prepare('SELECT id FROM orders WHERE user_id = ? ORDER BY id DESC')
      .all(userId) as Array<{ id: number }>;
    const orders: OrderDTO[] = [];
    for (const row of ids) {
      const order = this.findById(row.id);
      if (order) {
        orders.push(order);
      }
    }
    return orders;
  }

  listDuePending(dueBeforeIso: string): DueOrderRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, user_id, status, delivers_at
         FROM orders
         WHERE status = 'PENDING' AND delivers_at <= ?
         ORDER BY id ASC`,
      )
      .all(dueBeforeIso) as Array<{
      id: number;
      user_id: number;
      status: OrderStatus;
      delivers_at: string;
    }>;
    return rows.map((row) => ({
      id: row.id,
      userId: row.user_id,
      status: row.status,
      deliversAt: row.delivers_at,
    }));
  }

  markDelivered(orderId: number, deliveredAt: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE orders
         SET status = 'DELIVERED', delivered_at = ?
         WHERE id = ? AND status = 'PENDING'`,
      )
      .run(deliveredAt, orderId);
    return result.changes > 0;
  }

  listByShopId(shopId: number): OrderDTO[] {
    const orderIds = this.db
      .prepare(
        `SELECT DISTINCT o.id
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE oi.shop_id = ?
         ORDER BY o.id DESC`,
      )
      .all(shopId) as Array<{ id: number }>;

    const orders: OrderDTO[] = [];
    for (const row of orderIds) {
      const order = this.findById(row.id);
      if (!order) {
        continue;
      }
      const items = order.items.filter((item) => item.shopId === shopId);
      if (items.length === 0) {
        continue;
      }
      let subtotalCents = 0;
      let taxCents = 0;
      let marginCents = 0;
      let totalCents = 0;
      for (const item of items) {
        subtotalCents += item.basePriceCents * item.quantity;
        taxCents += item.taxCents * item.quantity;
        marginCents += item.marginCents * item.quantity;
        totalCents += item.finalPriceCents * item.quantity;
      }
      orders.push({
        ...order,
        items,
        subtotalCents,
        taxCents,
        marginCents,
        totalCents,
      });
    }
    return orders;
  }

  getShopIdsForOrder(orderId: number): number[] {
    const rows = this.db
      .prepare(
        `SELECT DISTINCT shop_id FROM order_items
         WHERE order_id = ? AND shop_id IS NOT NULL`,
      )
      .all(orderId) as Array<{ shop_id: number }>;
    return rows.map((row) => row.shop_id);
  }

  decrementStock(listingId: number, quantity: number, updatedAt: string): boolean {
    const result = this.db
      .prepare(
        `UPDATE listings
         SET stock = stock - ?, updated_at = ?
         WHERE id = ? AND stock >= ?`,
      )
      .run(quantity, updatedAt, listingId, quantity);
    return result.changes > 0;
  }
}
