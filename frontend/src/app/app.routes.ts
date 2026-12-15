import { Routes } from '@angular/router';
import {
  approvedVendorGuard,
  authGuard,
  guestGuard,
  pendingApprovalGuard,
  roleGuard,
} from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home').then((component) => component.Home),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/login/login').then((component) => component.LoginPage),
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register/register').then((component) => component.RegisterPage),
  },
  {
    path: 'pending-approval',
    canActivate: [authGuard, pendingApprovalGuard],
    loadComponent: () =>
      import('./features/auth/pending-approval/pending-approval').then(
        (component) => component.PendingApprovalPage,
      ),
  },
  {
    path: 'catalog',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/catalog/catalog').then((component) => component.CatalogPage),
  },
  {
    path: 'shops/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/shop-detail/shop-detail').then((component) => component.ShopDetailPage),
  },
  {
    path: 'listings/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/listing-detail/listing-detail').then(
        (component) => component.ListingDetailPage,
      ),
  },
  {
    path: 'cart',
    canActivate: [authGuard],
    loadComponent: () => import('./features/cart/cart').then((component) => component.CartPage),
  },
  {
    path: 'orders',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/orders/orders').then((component) => component.OrdersPage),
  },
  {
    path: 'orders/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/orders/order-detail').then((component) => component.OrderDetailPage),
  },
  {
    path: 'vendor',
    canActivate: [approvedVendorGuard],
    loadComponent: () =>
      import('./features/vendor/vendor-dashboard').then(
        (component) => component.VendorDashboardPage,
      ),
  },
  {
    path: 'admin/users',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/admin/admin-users').then((component) => component.AdminUsersPage),
  },
  {
    path: 'admin/shops',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/admin/admin-shops').then((component) => component.AdminShopsPage),
  },
  {
    path: 'dev-mailbox',
    canActivate: [roleGuard('ADMIN')],
    loadComponent: () =>
      import('./features/dev-mailbox/dev-mailbox').then((component) => component.DevMailboxPage),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
