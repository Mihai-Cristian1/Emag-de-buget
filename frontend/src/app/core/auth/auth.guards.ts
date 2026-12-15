import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from './auth.service';
import { Role, User } from './auth.models';

export function landingUrlFor(user: User): string {
  if (user.role === 'VENDOR' && user.approvalStatus !== 'APPROVED') {
    return '/pending-approval';
  }
  if (user.role === 'ADMIN') {
    return '/admin/users';
  }
  return '/catalog';
}

export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  if (auth.isAuthenticated()) {
    return true;
  }
  return router.createUrlTree(['/login'], {
    queryParams: state.url && state.url !== '/' ? { returnUrl: state.url } : {},
  });
};

export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.currentUser();

  if (!auth.isAuthenticated() || !user) {
    return true;
  }
  return router.createUrlTree([landingUrlFor(user)]);
};

export const pendingApprovalGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.currentUser();

  if (!auth.isAuthenticated() || !user) {
    return router.createUrlTree(['/login']);
  }
  if (user.role === 'VENDOR' && user.approvalStatus !== 'APPROVED') {
    return true;
  }
  return router.createUrlTree([landingUrlFor(user)]);
};

export function roleGuard(...roles: Role[]): CanActivateFn {
  return () => {
    const auth = inject(AuthService);
    const router = inject(Router);
    const user = auth.currentUser();

    if (!auth.isAuthenticated() || !user) {
      return router.createUrlTree(['/login']);
    }
    if (!roles.includes(user.role)) {
      return router.createUrlTree([landingUrlFor(user)]);
    }
    return true;
  };
}

export const approvedVendorGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const user = auth.currentUser();

  if (!auth.isAuthenticated() || !user) {
    return router.createUrlTree(['/login']);
  }
  if (user.role !== 'VENDOR' || user.approvalStatus !== 'APPROVED') {
    return router.createUrlTree([landingUrlFor(user)]);
  }
  return true;
};
