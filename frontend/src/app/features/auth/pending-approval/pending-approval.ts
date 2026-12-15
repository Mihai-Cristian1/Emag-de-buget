import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router } from '@angular/router';
import { getApiErrorMessage } from '../../../core/api/api-error';
import { landingUrlFor } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';

@Component({
  selector: 'app-pending-approval',
  imports: [MatCardModule, MatButtonModule],
  templateUrl: './pending-approval.html',
  styleUrl: './pending-approval.scss',
})
export class PendingApprovalPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly refreshing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.realtime.userUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        const current = this.auth.currentUser();
        if (!current || event.userId !== current.id) {
          return;
        }
        if (event.deleted || event.isActive === false) {
          this.auth.logout();
          void this.router.navigateByUrl('/login');
          return;
        }
        this.refreshStatus();
      });
  }

  protected refreshStatus(): void {
    if (this.refreshing()) {
      return;
    }
    this.refreshing.set(true);
    this.errorMessage.set(null);

    this.auth.refreshCurrentUser().subscribe({
      next: (response) => {
        this.refreshing.set(false);
        if (response.user.role !== 'VENDOR' || response.user.approvalStatus === 'APPROVED') {
          void this.router.navigateByUrl(landingUrlFor(response.user));
        }
      },
      error: (error: unknown) => {
        this.refreshing.set(false);
        this.errorMessage.set(
          getApiErrorMessage(error, 'Unable to check approval status. Try again.'),
        );
      },
    });
  }

  protected logout(): void {
    this.auth.logout();
    void this.router.navigateByUrl('/login');
  }
}
