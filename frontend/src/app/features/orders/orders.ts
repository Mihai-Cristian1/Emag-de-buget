import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
import { Order } from '../../core/orders/order.models';
import { OrdersService } from '../../core/orders/orders.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { formatRemaining } from '../../shared/countdown';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-orders',
  imports: [DatePipe, RouterLink, MatButtonModule, MatCardModule, MatProgressSpinnerModule, MoneyPipe],
  templateUrl: './orders.html',
  styleUrl: './orders.scss',
})
export class OrdersPage implements OnInit, OnDestroy {
  private readonly ordersService = inject(OrdersService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly orders = signal<Order[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly now = signal(Date.now());

  private timer: ReturnType<typeof setInterval> | null = null;

  ngOnInit(): void {
    this.loadOrders();
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.realtime.orderUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        this.orders.update((current) =>
          current.map((order) =>
            order.id === event.orderId
              ? {
                  ...order,
                  status: event.status,
                  deliversAt: event.deliversAt,
                  deliveredAt: event.deliveredAt,
                }
              : order,
          ),
        );
      });
  }

  ngOnDestroy(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  protected reload(): void {
    this.loadOrders();
  }

  protected remainingLabel(deliversAt: string): string {
    return formatRemaining(deliversAt, this.now());
  }

  private loadOrders(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.ordersService.getOrders().subscribe({
      next: (orders) => {
        this.orders.set(orders);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load your orders.'));
      },
    });
  }
}
