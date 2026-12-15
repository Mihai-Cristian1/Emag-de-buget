import { Routes } from '@angular/router';
import {
  authGuard,
  guestGuard,
  pendingApprovalGuard,
} from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./features/home/home').then((component) => component.Home),
  },
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login/login').then((component) => component.LoginPage),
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
    path: '**',
    redirectTo: '',
  },
];
