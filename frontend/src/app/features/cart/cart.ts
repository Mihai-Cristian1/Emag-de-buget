import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { getApiErrorMessage } from '../../core/api/api-error';
import { CartItem, CartView } from '../../core/cart/cart.models';
import { CartService } from '../../core/cart/cart.service';
import { PLATFORM_LABELS } from '../../core/catalog/catalog.models';
import { OrdersService } from '../../core/orders/orders.service';
import { formatRemaining, isPast } from '../../shared/countdown';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-cart',
  imports: [RouterLink, MatButtonModule, MatCardModule, MatProgressSpinnerModule, MoneyPipe],
  templateUrl: './cart.html',
  styleUrl: './cart.scss',
})
export class CartPage implements OnInit, OnDestroy {
  private readonly cartService = inject(CartService);
  private readonly ordersService = inject(OrdersService);
  private readonly router = inject(Router);

  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly cart = signal<CartView | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly updatingItemId = signal<number | null>(null);
  protected readonly checkingOut = signal(false);
  protected readonly now = signal(Date.now());

  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.loadCart();
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
  }

  ngOnDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  protected reload(): void {
    this.loadCart();
  }

  protected isExpired(item: CartItem): boolean {
    return item.expired || isPast(item.lockedUntil, this.now());
  }

  protected hasExpiredItems(): boolean {
    return (this.cart()?.items ?? []).some((item) => this.isExpired(item));
  }

  protected remainingLabel(lockedUntil: string): string {
    return formatRemaining(lockedUntil, this.now());
  }

  protected changeQuantity(item: CartItem, delta: number): void {
    const nextQuantity = item.quantity + delta;
    if (
      nextQuantity < 1 ||
      nextQuantity > item.listing.stock ||
      this.updatingItemId() !== null
    ) {
      return;
    }
    this.runCartAction(item.id, () => this.cartService.updateQuantity(item.id, nextQuantity));
  }

  protected removeItem(item: CartItem): void {
    this.runCartAction(item.id, () => this.cartService.removeItem(item.id));
  }

  protected refreshItem(item: CartItem): void {
    this.runCartAction(item.id, () => this.cartService.refreshItem(item.id));
  }

  protected checkout(): void {
    const cart = this.cart();
    if (
      !cart ||
      cart.items.length === 0 ||
      this.hasExpiredItems() ||
      this.checkingOut()
    ) {
      return;
    }

    this.checkingOut.set(true);
    this.actionError.set(null);
    this.ordersService.checkout().subscribe({
      next: (order) => {
        this.checkingOut.set(false);
        void this.router.navigate(['/orders', order.id]);
      },
      error: (error: unknown) => {
        this.checkingOut.set(false);
        this.actionError.set(getApiErrorMessage(error, 'Checkout failed. Please try again.'));
        this.refreshCartSilently();
      },
    });
  }

  private loadCart(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.cartService.getCart().subscribe({
      next: (cart) => {
        this.cart.set(cart);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load your cart.'));
      },
    });
  }

  private refreshCartSilently(): void {
    this.cartService.getCart().subscribe({
      next: (cart) => this.cart.set(cart),
      error: () => undefined,
    });
  }

  private runCartAction(itemId: number, action: () => Observable<CartView>): void {
    if (this.updatingItemId() !== null) {
      return;
    }
    this.updatingItemId.set(itemId);
    this.actionError.set(null);
    action().subscribe({
      next: (cart) => {
        this.cart.set(cart);
        this.updatingItemId.set(null);
      },
      error: (error: unknown) => {
        this.updatingItemId.set(null);
        this.actionError.set(getApiErrorMessage(error, 'Unable to update your cart.'));
        this.refreshCartSilently();
      },
    });
  }
}
