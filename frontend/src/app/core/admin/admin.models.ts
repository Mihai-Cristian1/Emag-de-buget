import { ApprovalStatus, LuckSummary, User } from '../auth/auth.models';

export interface AdminUser extends User {
  luck: LuckSummary;
}

export interface AdminUserUpdate {
  username?: string;
  email?: string;
  isActive?: boolean;
  approvalStatus?: ApprovalStatus;
}

export type EmailStatus = 'QUEUED' | 'SENT' | 'FAILED';

export interface EmailRecord {
  id: number;
  toEmail: string;
  subject: string;
  bodyText: string;
  bodyHtml: string;
  template: string;
  status: EmailStatus;
  createdAt: string;
}
