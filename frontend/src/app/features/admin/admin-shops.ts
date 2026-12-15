import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { getApiErrorMessage } from '../../core/api/api-error';
import { AdminShop } from '../../core/catalog/catalog.models';
import { AdminService } from '../../core/admin/admin.service';

@Component({
  selector: 'app-admin-shops',
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCardModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatInputModule,
    MatProgressSpinnerModule,
  ],
  templateUrl: './admin-shops.html',
  styleUrl: './admin-shops.scss',
})
export class AdminShopsPage implements OnInit {
  private readonly adminService = inject(AdminService);
  private readonly formBuilder = inject(NonNullableFormBuilder);

  protected readonly shops = signal<AdminShop[]>([]);
  protected readonly loading = signal(true);
  protected readonly errorMessage = signal<string | null>(null);
  protected readonly actionError = signal<string | null>(null);
  protected readonly editingShopId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly editForm = this.formBuilder.group({
    name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(80)]],
    description: ['', [Validators.maxLength(500)]],
    isActive: [true],
  });

  ngOnInit(): void {
    this.loadShops();
  }

  protected reload(): void {
    this.loadShops();
  }

  protected startEdit(shop: AdminShop): void {
    this.editingShopId.set(shop.id);
    this.actionError.set(null);
    this.editForm.patchValue({
      name: shop.name,
      description: shop.description,
      isActive: shop.isActive,
    });
  }

  protected cancelEdit(): void {
    this.editingShopId.set(null);
  }

  protected saveEdit(): void {
    const shopId = this.editingShopId();
    if (shopId === null) {
      return;
    }
    if (this.editForm.invalid) {
      this.editForm.markAllAsTouched();
      return;
    }
    if (this.saving()) {
      return;
    }

    this.saving.set(true);
    this.actionError.set(null);
    this.adminService.updateShop(shopId, this.editForm.getRawValue()).subscribe({
      next: (updated) => {
        this.shops.update((current) =>
          current.map((shop) =>
            shop.id === updated.id ? { ...shop, ...updated } : shop,
          ),
        );
        this.saving.set(false);
        this.editingShopId.set(null);
      },
      error: (error: unknown) => {
        this.saving.set(false);
        this.actionError.set(getApiErrorMessage(error, 'Unable to update shop.'));
      },
    });
  }

  protected toggleActive(shop: AdminShop): void {
    this.actionError.set(null);
    this.adminService.updateShop(shop.id, { isActive: !shop.isActive }).subscribe({
      next: (updated) => {
        this.shops.update((current) =>
          current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
        );
      },
      error: (error: unknown) => {
        this.actionError.set(getApiErrorMessage(error, 'Unable to change shop visibility.'));
      },
    });
  }

  protected deleteShop(shop: AdminShop): void {
    if (!window.confirm(`Delete shop "${shop.name}" and all its listings?`)) {
      return;
    }
    this.actionError.set(null);
    this.adminService.deleteShop(shop.id).subscribe({
      next: () => {
        this.shops.update((current) => current.filter((item) => item.id !== shop.id));
        if (this.editingShopId() === shop.id) {
          this.editingShopId.set(null);
        }
      },
      error: (error: unknown) => {
        this.actionError.set(getApiErrorMessage(error, 'Unable to delete shop.'));
      },
    });
  }

  private loadShops(): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.adminService.getShops().subscribe({
      next: (shops) => {
        this.shops.set(shops);
        this.loading.set(false);
      },
      error: (error: unknown) => {
        this.loading.set(false);
        this.errorMessage.set(getApiErrorMessage(error, 'Unable to load shops.'));
      },
    });
  }
}
