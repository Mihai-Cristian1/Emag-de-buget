export type Role = 'CUSTOMER' | 'VENDOR' | 'ADMIN';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface UserDTO {
  id: number;
  username: string;
  email: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AuthenticatedUser = UserDTO;

export interface LuckSummary {
  accumulatedActiveSeconds: number;
  luckFactor: number;
  lastAccessAt: string;
}
