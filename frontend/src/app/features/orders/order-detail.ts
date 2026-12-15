import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { getApiErrorMessage } from '../../core/api/api-error';
import { PLATFORM_LABELS } from '../../core/catalog/catalog.models';
import { Order } from '../../core/orders/order.models';
import { OrdersService } from '../../core/orders/orders.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { formatRemaining } from '../../shared/countdown';
import { MoneyPipe } from '../../shared/money.pipe';

@Component({
  selector: 'app-order-detail',
  imports: [DatePipe, RouterLink, MatButtonModule, MatCardModule, MatProgressSpinnerModule, MoneyPipe],
  templateUrl: './order-detail.html',
  styleUrl: './order-detail.scss',
})
export class OrderDetailPage implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly ordersService = inject(OrdersService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);

  protected readonly platformLabels = PLATFORM_LABELS;
  protected readonly order = signal<Order | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly now = signal(Date.now());

  private timer: ReturnType<typeof setInterval> | null = null;
  private orderId: number | null = null;

  ngOnInit(): void {
    const rawId = this.route.snapshot.paramMap.get('id');
    const orderId = rawId ? Number(rawId) : NaN;
    if (!Number.isInteger(orderId) || orderId <= 0) {
      this.loading.set(false);
      this.errorMessage.set('Invalid order id.');
      return;
    }
    this.orderId = orderId;
    this.loadOrder();
    this.timer = setInterval(() => this.now.set(Date.now()), 1000);
    this.realtime.orderUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.orderId !== this.orderId) {
          return;
        }
        this.order.update((current) =>
          current
            ? {
                ...current,
                status: event.status,
                deliversAt: event.deliversAt,
                deliveredAt: event.deliveredAt,
              }
            : current,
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
    this.loadOrder();
  }

  protected remainingLabel(deliversAt: string): string {
    return formatRemaining(deliversAt, this.now());
  }

  private loadOrder(): void {
    if (this.orderId === null) {
      return;
    }
    this.loading.set(true);
    this.errorMessage.set(null);
    this.ordersService.getOrder(this.orderId).subscribe({
      next: (order) => {
        this.order.set(order);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load this order.'));
      },
    });
  }
}
