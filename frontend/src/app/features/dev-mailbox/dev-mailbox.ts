import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { getApiErrorMessage } from '../../core/api/api-error';
import { AdminService } from '../../core/admin/admin.service';
import { EmailRecord } from '../../core/admin/admin.models';

@Component({
  selector: 'app-dev-mailbox',
  imports: [DatePipe, MatButtonModule, MatCardModule, MatProgressSpinnerModule],
  templateUrl: './dev-mailbox.html',
  styleUrl: './dev-mailbox.scss',
})
export class DevMailboxPage implements OnInit {
  private readonly adminService = inject(AdminService);

  protected readonly emails = signal<EmailRecord[]>([]);
  protected readonly selected = signal<EmailRecord | null>(null);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadMailbox();
  }

  protected reload(): void {
    this.loadMailbox();
  }

  protected selectEmail(email: EmailRecord): void {
    this.detailLoading.set(true);
    this.detailError.set(null);
    this.adminService.getEmail(email.id).subscribe({
      next: (detail) => {
        this.selected.set(detail);
        this.detailLoading.set(false);
      },
      error: (error: unknown) => {
        this.detailLoading.set(false);
        this.detailError.set(getApiErrorMessage(error, 'Unable to load this email.'));
      },
    });
  }

  private loadMailbox(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminService.getMailbox().subscribe({
      next: (emails) => {
        this.emails.set(emails);
        this.loading.set(false);
        if (!this.selected() && emails.length > 0) {
          const first = emails[0];
          if (first) {
            this.selectEmail(first);
          }
        }
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load the mail outbox.'));
      },
    });
  }
}
