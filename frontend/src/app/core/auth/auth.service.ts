import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, firstValueFrom, tap } from 'rxjs';
import { AuthResponse, MeResponse, RegisterPayload, User } from './auth.models';

const TOKEN_STORAGE_KEY = 'oss_auth_token';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly tokenState = signal<string | null>(this.readStoredToken());

  readonly currentUser = signal<User | null>(null);
  readonly token = this.tokenState.asReadonly();

  readonly isAuthenticated = computed(
    () => this.tokenState() !== null && this.currentUser() !== null,
  );
  readonly isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');
  readonly isVendor = computed(() => this.currentUser()?.role === 'VENDOR');
  readonly isCustomer = computed(() => this.currentUser()?.role === 'CUSTOMER');
  readonly isApprovedVendor = computed(() => {
    const user = this.currentUser();
    return user?.role === 'VENDOR' && user.approvalStatus === 'APPROVED';
  });
  readonly isPendingVendor = computed(() => {
    const user = this.currentUser();
    return user?.role === 'VENDOR' && user.approvalStatus === 'PENDING';
  });

  async initialize(): Promise<void> {
    if (!this.tokenState()) {
      return;
    }
    try {
      const response = await firstValueFrom(this.http.get<MeResponse>('/api/auth/me'));
      this.currentUser.set(response.user);
    } catch {
      this.clearSession();
    }
  }

  login(identifier: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/login', { identifier, password })
      .pipe(tap((response) => this.setSession(response)));
  }

  register(payload: RegisterPayload): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>('/api/auth/register', payload)
      .pipe(tap((response) => this.setSession(response)));
  }

  refreshCurrentUser(): Observable<MeResponse> {
    return this.http
      .get<MeResponse>('/api/auth/me')
      .pipe(tap((response) => this.currentUser.set(response.user)));
  }

  logout(): void {
    this.clearSession();
  }

  getToken(): string | null {
    return this.tokenState();
  }

  private setSession(response: AuthResponse): void {
    try {
      localStorage.setItem(TOKEN_STORAGE_KEY, response.token);
    } catch {
      // Storage can be unavailable in strict privacy modes; the in-memory session still works.
    }
    this.tokenState.set(response.token);
    this.currentUser.set(response.user);
  }

  private clearSession(): void {
    try {
      localStorage.removeItem(TOKEN_STORAGE_KEY);
    } catch {
      // Ignore storage access errors.
    }
    this.tokenState.set(null);
    this.currentUser.set(null);
  }

  private readStoredToken(): string | null {
    try {
      return localStorage.getItem(TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  }
}
