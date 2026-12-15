import { DatePipe } from '@angular/common';
import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSelectModule } from '@angular/material/select';
import { getApiErrorMessage } from '../../core/api/api-error';
import { AdminService } from '../../core/admin/admin.service';
import {
  AdminUser,
  AdminUserUpdate,
} from '../../core/admin/admin.models';
import { ApprovalStatus, Role } from '../../core/auth/auth.models';
import { RealtimeService } from '../../core/realtime/realtime.service';

@Component({
  selector: 'app-admin-users',
  imports: [
    DatePipe,
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
    MatSelectModule,
  ],
  templateUrl: './admin-users.html',
  styleUrl: './admin-users.scss',
})
export class AdminUsersPage implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly realtime = inject(RealtimeService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly users = signal<AdminUser[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly editingUserId = signal<number | null>(null);
  protected readonly editingRole = signal<Role | null>(null);
  protected readonly saving = signal(false);
  protected readonly updatingUserId = signal<number | null>(null);
  protected readonly approvalOptions: ApprovalStatus[] = ['PENDING', 'APPROVED', 'REJECTED'];
  protected readonly editForm = this.formBuilder.group({
    username: ['', [Validators.required, Validators.minLength(3), Validators.maxLength(30)]],
    email: ['', [Validators.required, Validators.email]],
    isActive: [true],
    approvalStatus: this.formBuilder.control<ApprovalStatus>('APPROVED', [Validators.required]),
  });

  ngOnInit(): void {
    this.loadUsers();
    this.realtime.userUpdated$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((event) => {
        if (event.deleted) {
          this.users.update((current) => current.filter((user) => user.id !== event.userId));
          return;
        }
        this.loadUsers(true);
      });
  }

  protected reload(): void {
    this.loadUsers();
  }

  protected startEdit(user: AdminUser): void {
    this.editingUserId.set(user.id);
    this.editingRole.set(user.role);
    this.actionError.set(null);
    this.editForm.patchValue({
      username: user.username,
      email: user.email,
      isActive: user.isActive,
      approvalStatus: user.approvalStatus,
    });
  }

  protected cancelEdit(): void {
    this.editingUserId.set(null);
    this.editingRole.set(null);
  }

  protected saveEdit(): void {
    const userId = this.editingUserId();
    if (userId === null) {
      return;
    }
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    if (this.saving()) {
      return;
    }

    const raw = this.editForm.getRawValue();
    const payload: AdminUserUpdate = {
      username: raw.username,
      email: raw.email,
      isActive: raw.isActive,
    };
    if (this.editingRole() === 'VENDOR') {
      payload.approvalStatus = raw.approvalStatus;
    }

    this.saving.set(true);
    this.actionError.set(null);
    this.adminService.updateUser(userId, payload).subscribe({
      next: (user) => {
        this.replaceUser(user);
        this.saving.set(false);
        this.cancelEdit();
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.actionError.set(getApiErrorMessage(error, 'Unable to update account.'));
      },
    });
  }

  protected approveVendor(user: AdminUser, approvalStatus: ApprovalStatus): void {
    this.quickUpdate(user, { approvalStatus });
  }

  protected toggleActive(user: AdminUser): void {
    this.quickUpdate(user, { isActive: !user.isActive });
  }

  protected deleteUser(user: AdminUser): void {
    if (!window.confirm(`Delete account "${user.username}" and all related data?`)) {
      return;
    }
    this.actionError.set(null);
    this.updatingUserId.set(user.id);
    this.adminService.deleteUser(user.id).subscribe({
      next: () => {
        this.users.update((current) => current.filter((item) => item.id !== user.id));
        this.updatingUserId.set(null);
        if (this.editingUserId() === user.id) {
          this.cancelEdit();
        }
      },
      error: (error: unknown) => {
        this.updatingUserId.set(null);
        this.actionError.set(getApiErrorMessage(error, 'Unable to delete account.'));
      },
    });
  }

  private quickUpdate(user: AdminUser, payload: AdminUserUpdate): void {
    if (this.updatingUserId() !== null) {
      return;
    }
    this.actionError.set(null);
    this.updatingUserId.set(user.id);
    this.adminService.updateUser(user.id, payload).subscribe({
      next: (updated) => {
        this.replaceUser(updated);
        this.updatingUserId.set(null);
      },
      error: (error: unknown) => {
        this.updatingUserId.set(null);
        this.actionError.set(getApiErrorMessage(error, 'Unable to update account.'));
      },
    });
  }

  private replaceUser(user: AdminUser): void {
    this.users.update((current) =>
      current.map((item) => (item.id === user.id ? user : item)),
    );
  }

  private loadUsers(silent = false): void {
    if (!silent) {
      this.loading.set(true);
      this.errorMessage.set(null);
    }
    this.adminService.getUsers().subscribe({
      next: (users) => {
        this.users.set(users);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        if (silent) {
          return;
        }
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load accounts.'));
      },
    });
  }
}
