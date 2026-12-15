export type Role = 'CUSTOMER' | 'VENDOR' | 'ADMIN';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type RegisterRole = 'CUSTOMER' | 'VENDOR';

export interface User {
  id: number;
  username: string;
  email: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LuckSummary {
  accumulatedActiveSeconds: number;
  luckFactor: number;
  lastAccessAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface MeResponse {
  user: User;
  luck: LuckSummary;
}

export interface RegisterPayload {
  username: string;
  email: string;
  password: string;
  role: RegisterRole;
}
