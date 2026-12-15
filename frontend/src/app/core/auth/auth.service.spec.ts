import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthResponse, User } from './auth.models';
import { AuthService } from './auth.service';

const customer: User = {
  id: 1,
  username: 'player_one',
  email: 'player@example.com',
  role: 'CUSTOMER',
  approvalStatus: 'APPROVED',
  isActive: true,
  createdAt: '2026-12-15T10:00:00.000Z',
  updatedAt: '2026-12-15T10:00:00.000Z',
};

const authResponse: AuthResponse = { token: 'jwt-token', user: customer };

describe('AuthService', () => {
  let service: AuthService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(AuthService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
    localStorage.clear();
  });

  it('logs in, stores the token and current user, and flips auth signals', () => {
    let received: AuthResponse | undefined;
    service.login('player_one', 'Password123!').subscribe((response) => {
      received = response;
    });

    const request = httpTesting.expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      identifier: 'player_one',
      password: 'Password123!',
    });
    request.flush(authResponse);

    expect(received?.user.username).toBe('player_one');
    expect(service.currentUser()).toEqual(customer);
    expect(service.isAuthenticated()).toBe(true);
    expect(service.isCustomer()).toBe(true);
    expect(service.isApprovedVendor()).toBe(false);
    expect(service.getToken()).toBe('jwt-token');
    expect(localStorage.getItem('oss_auth_token')).toBe('jwt-token');
  });

  it('registers a vendor and keeps the pending approval flag', () => {
    const vendor: User = {
      ...customer,
      id: 2,
      username: 'vendor_one',
      email: 'vendor@example.com',
      role: 'VENDOR',
      approvalStatus: 'PENDING',
    };

    service
      .register({
        username: 'vendor_one',
        email: 'vendor@example.com',
        password: 'Password123!',
        role: 'VENDOR',
      })
      .subscribe();

    const request = httpTesting.expectOne('/api/auth/register');
    expect(request.request.method).toBe('POST');
    expect(request.request.body.role).toBe('VENDOR');
    request.flush({ token: 'vendor-token', user: vendor });

    expect(service.currentUser()).toEqual(vendor);
    expect(service.isPendingVendor()).toBe(true);
    expect(service.isApprovedVendor()).toBe(false);
  });

  it('restores a session from a stored token during initialize()', async () => {
    TestBed.resetTestingModule();
    localStorage.setItem('oss_auth_token', 'stored-token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const restored = TestBed.inject(AuthService);
    const restoredHttp = TestBed.inject(HttpTestingController);

    const initialization = restored.initialize();
    const request = restoredHttp.expectOne('/api/auth/me');
    expect(request.request.method).toBe('GET');
    request.flush({
      user: customer,
      luck: {
        accumulatedActiveSeconds: 0,
        luckFactor: 0,
        lastAccessAt: '2026-12-15T10:00:00.000Z',
      },
    });
    await initialization;

    expect(restored.currentUser()).toEqual(customer);
    expect(restored.isAuthenticated()).toBe(true);
    restoredHttp.verify();
  });

  it('clears an invalid stored session and logs out locally', async () => {
    TestBed.resetTestingModule();
    localStorage.setItem('oss_auth_token', 'expired-token');
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const restored = TestBed.inject(AuthService);
    const restoredHttp = TestBed.inject(HttpTestingController);

    const initialization = restored.initialize();
    const request = restoredHttp.expectOne('/api/auth/me');
    request.flush(
      { error: { code: 'INVALID_TOKEN', message: 'Invalid token' } },
      { status: 401, statusText: 'Unauthorized' },
    );
    await initialization;

    expect(restored.currentUser()).toBeNull();
    expect(restored.isAuthenticated()).toBe(false);
    expect(localStorage.getItem('oss_auth_token')).toBeNull();
    restoredHttp.verify();
  });

  it('logs out and clears the stored session', () => {
    service.login('player_one', 'Password123!').subscribe();
    httpTesting.expectOne('/api/auth/login').flush(authResponse);

    service.logout();

    expect(service.currentUser()).toBeNull();
    expect(service.isAuthenticated()).toBe(false);
    expect(service.getToken()).toBeNull();
    expect(localStorage.getItem('oss_auth_token')).toBeNull();
  });
});
