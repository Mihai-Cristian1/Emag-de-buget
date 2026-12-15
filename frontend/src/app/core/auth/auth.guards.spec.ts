import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  Router,
  RouterStateSnapshot,
  UrlTree,
  provideRouter,
} from '@angular/router';
import {
  approvedVendorGuard,
  authGuard,
  guestGuard,
  pendingApprovalGuard,
  roleGuard,
} from './auth.guards';
import { User } from './auth.models';
import { AuthService } from './auth.service';

const baseUser: User = {
  id: 1,
  username: 'player_one',
  email: 'player@example.com',
  role: 'CUSTOMER',
  approvalStatus: 'APPROVED',
  isActive: true,
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
};

function configureGuardTest(user: User | null): void {
  const fakeAuth = {
    currentUser: () => user,
    isAuthenticated: () => user !== null,
  };
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: AuthService, useValue: fakeAuth }],
  });
}

function serialize(result: unknown): string {
  const router = TestBed.inject(Router);
  return result instanceof UrlTree ? router.serializeUrl(result) : String(result);
}

const dummyRoute = {} as ActivatedRouteSnapshot;
const dummyState = { url: '/catalog' } as RouterStateSnapshot;

describe('Auth guards', () => {
  it('redirects unauthenticated users to login with a return url', () => {
    configureGuardTest(null);
    const result = TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState));
    expect(serialize(result)).toBe('/login?returnUrl=%2Fcatalog');
  });

  it('lets authenticated users through authGuard', () => {
    configureGuardTest(baseUser);
    const result = TestBed.runInInjectionContext(() => authGuard(dummyRoute, dummyState));
    expect(result).toBe(true);
  });

  it('redirects authenticated users away from guest routes by role/approval', () => {
    configureGuardTest(baseUser);
    expect(serialize(TestBed.runInInjectionContext(() => guestGuard(dummyRoute, dummyState)))).toBe('/catalog');

    TestBed.resetTestingModule();
    const pendingVendor: User = {
      ...baseUser,
      role: 'VENDOR',
      approvalStatus: 'PENDING',
    };
    configureGuardTest(pendingVendor);
    expect(serialize(TestBed.runInInjectionContext(() => guestGuard(dummyRoute, dummyState)))).toBe('/pending-approval');
  });

  it('restricts pending approval route to non-approved vendors', () => {
    configureGuardTest(baseUser);
    expect(serialize(TestBed.runInInjectionContext(() => pendingApprovalGuard(dummyRoute, dummyState)))).toBe('/catalog');

    TestBed.resetTestingModule();
    const pendingVendor: User = { ...baseUser, role: 'VENDOR', approvalStatus: 'PENDING' };
    configureGuardTest(pendingVendor);
    expect(TestBed.runInInjectionContext(() => pendingApprovalGuard(dummyRoute, dummyState))).toBe(true);
  });

  it('enforces approved vendor and role guards', () => {
    configureGuardTest(baseUser);
    expect(serialize(TestBed.runInInjectionContext(() => approvedVendorGuard(dummyRoute, dummyState)))).toBe('/catalog');
    expect(serialize(TestBed.runInInjectionContext(() => roleGuard('ADMIN')(dummyRoute, dummyState)))).toBe('/catalog');

    TestBed.resetTestingModule();
    const approvedVendor: User = { ...baseUser, role: 'VENDOR', approvalStatus: 'APPROVED' };
    configureGuardTest(approvedVendor);
    expect(TestBed.runInInjectionContext(() => approvedVendorGuard(dummyRoute, dummyState))).toBe(true);
    expect(TestBed.runInInjectionContext(() => roleGuard('VENDOR')(dummyRoute, dummyState))).toBe(true);
  });
});
