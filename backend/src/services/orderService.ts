import { PRICING } from '../config/pricing';
import type { Db } from '../db/connection';
import type { MailService } from '../mail/MailService';
import { buildOrderConfirmationEmail } from '../mail/templates';
import { AppError } from '../middlewares/errorHandler';
import type { RealtimeBus } from '../realtime/realtimeBus';
import { CartRepository } from '../repositories/cartRepository';
import { OrderRepository } from '../repositories/orderRepository';
import { ShopRepository } from '../repositories/shopRepository';
import { UserRepository } from '../repositories/userRepository';
import type { OrderDTO } from '../types/order';
import { generateMockKey } from '../utils/keys';
import type { EngagementService } from './engagementService';

export interface OrderServiceOptions {
  db: Db;
  engagementService: EngagementService;
  mailService: MailService;
  realtimeBus?: RealtimeBus;
  now?: () => Date;
  keyGenerator?: () => string;
  deliveryDelaySeconds?: number;
}

export class OrderService {
  private readonly db: Db;
  private readonly carts: CartRepository;
  private readonly orders: OrderRepository;
  private readonly shops: ShopRepository;
  private readonly users: UserRepository;
  private readonly engagement: EngagementService;
  private readonly mail: MailService;
  private readonly realtimeBus: RealtimeBus | undefined;
  private readonly now: () => Date;
  private readonly keyGenerator: () => string;
  private readonly deliveryDelaySeconds: number;

  constructor(options: OrderServiceOptions) {
    this.db = options.db;
    this.carts = new CartRepository(options.db);
    this.orders = new OrderRepository(options.db);
    this.shops = new ShopRepository(options.db);
    this.users = new UserRepository(options.db);
    this.engagement = options.engagementService;
    this.mail = options.mailService;
    this.realtimeBus = options.realtimeBus;
    this.now = options.now ?? (() => new Date());
    this.keyGenerator = options.keyGenerator ?? generateMockKey;
    this.deliveryDelaySeconds =
      options.deliveryDelaySeconds ?? PRICING.ORDER_DELIVERY_DELAY_SECONDS;
  }

  async checkout(userId: number): Promise<OrderDTO> {
    const now = this.now();
    const nowIso = now.toISOString();
    const deliversAt = new Date(now.getTime() + this.deliveryDelaySeconds * 1000).toISOString();

    const checkoutTransaction = this.db.transaction(
      (): {
        orderId: number;
        stockUpdates: Array<{ listingId: number; stock: number }>;
      } => {
        const items = this.carts.listJoinedByUserId(userId);
        if (items.length === 0) {
          throw new AppError(400, 'CART_EMPTY', 'Your cart is empty.');
        }

        const expiredItemIds = items
          .filter((item) => {
            const lockedUntilMs = Date.parse(item.lockedUntil);
            return !Number.isFinite(lockedUntilMs) || lockedUntilMs <= now.getTime();
          })
          .map((item) => item.id);
        if (expiredItemIds.length > 0) {
          throw new AppError(
            409,
            'PRICE_LOCK_EXPIRED',
            'One or more price locks have expired. Refresh the affected items before checking out.',
            { itemIds: expiredItemIds },
          );
        }

        for (const item of items) {
          if (!item.listing.isActive || !item.listing.shopIsActive) {
            throw new AppError(
              409,
              'LISTING_UNAVAILABLE',
              `"${item.listing.title}" is no longer available.`,
              { itemId: item.id, listingId: item.listingId },
            );
          }
          if (item.quantity < 1 || item.listing.stock < item.quantity) {
            throw new AppError(
              409,
              'OUT_OF_STOCK',
              `Not enough stock is available for "${item.listing.title}".`,
              { itemId: item.id, listingId: item.listingId, available: item.listing.stock },
            );
          }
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

        const orderId = this.orders.createOrder({
          userId,
          status: 'PENDING',
          subtotalCents,
          taxCents,
          marginCents,
          totalCents,
          createdAt: nowIso,
          paidAt: nowIso,
          deliversAt,
          deliveredAt: null,
        });

        const stockUpdates: Array<{ listingId: number; stock: number }> = [];
        for (const item of items) {
          const decremented = this.orders.decrementStock(
            item.listingId,
            item.quantity,
            nowIso,
          );
          if (!decremented) {
            throw new AppError(
              409,
              'OUT_OF_STOCK',
              `Not enough stock is available for "${item.listing.title}".`,
            );
          }
          stockUpdates.push({
            listingId: item.listingId,
            stock: item.listing.stock - item.quantity,
          });

          const itemTotalCents = item.finalPriceCents * item.quantity;
          const orderItemId = this.orders.insertOrderItem({
            orderId,
            listingId: item.listingId,
            shopId: item.listing.shopId,
            shopName: item.listing.shopName,
            titleSnapshot: item.listing.title,
            platformSnapshot: item.listing.platform,
            quantity: item.quantity,
            basePriceCents: item.basePriceCents,
            taxCents: item.taxCents,
            marginRate: item.marginRate,
            marginCents: item.marginCents,
            finalPriceCents: item.finalPriceCents,
            itemTotalCents,
          });

          for (let unit = 0; unit < item.quantity; unit += 1) {
            const keyCode = this.generateUniqueKey();
            this.orders.insertOrderKey(orderItemId, keyCode, nowIso);
          }
        }

        this.carts.deleteByUserId(userId);
        const purchasedListingIds = [...new Set(items.map((item) => item.listingId))];
        this.engagement.resetAfterPurchase(userId, purchasedListingIds, now);

        return { orderId, stockUpdates };
      },
    );

    const { orderId, stockUpdates } = checkoutTransaction();
    const order = this.orders.findById(orderId);
    if (!order) {
      throw new AppError(500, 'ORDER_CREATION_FAILED', 'Unable to load created order.');
    }

    const user = this.users.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    await this.mail.send(
      buildOrderConfirmationEmail({ username: user.username, email: user.email }, order),
    );

    if (this.realtimeBus) {
      for (const update of stockUpdates) {
        this.realtimeBus.emitStockUpdated(update);
      }
    }

    return order;
  }

  listUserOrders(userId: number): OrderDTO[] {
    return this.orders.listByUserId(userId);
  }

  getUserOrder(userId: number, orderId: number): OrderDTO {
    const order = this.orders.findById(orderId);
    if (!order || order.userId !== userId) {
      throw new AppError(404, 'ORDER_NOT_FOUND', 'Order not found.');
    }
    return order;
  }

  listVendorOrders(vendorId: number): OrderDTO[] {
    const shop = this.shops.findByOwnerId(vendorId);
    if (!shop) {
      return [];
    }
    return this.orders.listByShopId(shop.id);
  }

  deliverDueOrders(at: Date = this.now()): OrderDTO[] {
    const iso = at.toISOString();
    const dueOrders = this.orders.listDuePending(iso);
    const delivered: OrderDTO[] = [];

    for (const due of dueOrders) {
      if (!this.orders.markDelivered(due.id, iso)) {
        continue;
      }
      const order = this.orders.findById(due.id);
      if (!order) {
        continue;
      }
      delivered.push(order);
      if (this.realtimeBus) {
        this.realtimeBus.emitOrderUpdated({
          orderId: order.id,
          userId: order.userId,
          shopIds: this.orders.getShopIdsForOrder(order.id),
          status: 'DELIVERED',
          deliversAt: order.deliversAt,
          deliveredAt: order.deliveredAt,
        });
      }
    }

    return delivered;
  }

  private generateUniqueKey(): string {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const keyCode = this.keyGenerator();
      if (!this.orders.keyExists(keyCode)) {
        return keyCode;
      }
    }
    throw new AppError(500, 'KEY_GENERATION_FAILED', 'Unable to generate a unique key.');
  }
}
