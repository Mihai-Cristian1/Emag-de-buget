import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { LuckSummary } from '../auth/auth.models';
import { AuthService } from '../auth/auth.service';

export const HEARTBEAT_INTERVAL_MS = 15_000;

@Injectable({ providedIn: 'root' })
export class EngagementService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly luckState = signal<LuckSummary | null>(null);
  private timer: ReturnType<typeof setInterval> | null = null;

  readonly luck = this.luckState.asReadonly();

  start(): void {
    if (this.timer !== null) {
      return;
    }
    this.timer = setInterval(() => {
      this.beat();
    }, HEARTBEAT_INTERVAL_MS);
  }

  stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.luckState.set(null);
  }

  private beat(): void {
    if (!this.auth.isAuthenticated() || document.visibilityState !== 'visible') {
      return;
    }
    this.http.post<LuckSummary>('/api/engagement/heartbeat', {}).subscribe({
      next: (summary) => this.luckState.set(summary),
      error: () => undefined,
    });
  }
}
