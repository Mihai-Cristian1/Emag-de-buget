import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { Router } from '@angular/router';
import { getApiErrorMessage } from '../../../core/api/api-error';
import { landingUrlFor } from '../../../core/auth/auth.guards';
import { AuthService } from '../../../core/auth/auth.service';

@Component({
  selector: 'app-pending-approval',
  imports: [MatCardModule, MatButtonModule],
  templateUrl: './pending-approval.html',
  styleUrl: './pending-approval.scss',
})
export class PendingApprovalPage {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly user = this.auth.currentUser;
  protected readonly refreshing = signal(false);
  protected readonly errorMessage = signal<string | null>(null);

  protected refreshStatus(): void {
    if (this.refreshing()) {
      return;
    }
    this.refreshing.set(true);
    this.errorMessage.set(null);

    this.auth.refreshCurrentUser().subscribe({
      next: (response) => {
        this.refreshing.set(false);
        if (
          response.user.role !== 'VENDOR' ||
          response.user.approvalStatus === 'APPROVED'
        ) {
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
