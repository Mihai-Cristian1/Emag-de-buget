import type { Db } from '../db/connection';
import { AppError } from '../middlewares/errorHandler';
import type { RealtimeBus } from '../realtime/realtimeBus';
import { LuckRepository } from '../repositories/luckRepository';
import { UserRepository } from '../repositories/userRepository';
import type { AdminUserDTO, UserDTO } from '../types/domain';
import { computeLuckFactor } from '../utils/luck';
import { adminUserUpdateSchema, type AdminUserUpdateInput } from '../validation/admin';
import { parseInput } from '../validation/parse';

export interface AdminServiceOptions {
  db: Db;
  realtimeBus?: RealtimeBus;
  now?: () => Date;
}

export class AdminService {
  private readonly users: UserRepository;
  private readonly luck: LuckRepository;
  private readonly realtimeBus: RealtimeBus | undefined;
  private readonly now: () => Date;

  constructor(options: AdminServiceOptions) {
    this.users = new UserRepository(options.db);
    this.luck = new LuckRepository(options.db);
    this.realtimeBus = options.realtimeBus;
    this.now = options.now ?? (() => new Date());
  }

  listUsers(): AdminUserDTO[] {
    return this.users.listAll().map((user) => this.withLuck(user));
  }

  updateUser(
    actingAdminId: number,
    targetUserId: number,
    rawInput: unknown,
  ): AdminUserDTO {
    const input: AdminUserUpdateInput = parseInput(
      adminUserUpdateSchema,
      rawInput,
      'Invalid account update data.',
    );
    const target = this.users.findRecordById(targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    if (input.approvalStatus !== undefined && target.role !== 'VENDOR') {
      throw new AppError(
        400,
        'INVALID_APPROVAL_CHANGE',
        'Approval status can only be changed for vendor accounts.',
      );
    }

    if (input.isActive === false) {
      if (targetUserId === actingAdminId) {
        throw new AppError(
          409,
          'SELF_ACTION_NOT_ALLOWED',
          'You cannot deactivate your own administrator account.',
        );
      }
      if (target.role === 'ADMIN' && this.users.countActiveAdmins() <= 1) {
        throw new AppError(
          409,
          'LAST_ADMIN_PROTECTED',
          'At least one active administrator account must remain.',
        );
      }
    }

    if (input.username !== undefined) {
      const existing = this.users.findRecordByUsername(input.username);
      if (existing && existing.id !== targetUserId) {
        throw new AppError(409, 'USERNAME_TAKEN', 'This username is already taken.');
      }
    }
    if (input.email !== undefined) {
      const existing = this.users.findRecordByEmail(input.email);
      if (existing && existing.id !== targetUserId) {
        throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
      }
    }

    const updated = this.users.update(
      targetUserId,
      {
        ...(input.username !== undefined ? { username: input.username } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(input.approvalStatus !== undefined
          ? { approvalStatus: input.approvalStatus }
          : {}),
      },
      this.now().toISOString(),
    );
    if (!updated) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    if (this.realtimeBus) {
      this.realtimeBus.emitUserUpdated({
        userId: updated.id,
        ...(input.approvalStatus !== undefined
          ? { approvalStatus: input.approvalStatus }
          : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        role: updated.role,
      });
    }

    return this.withLuck(updated);
  }

  deleteUser(actingAdminId: number, targetUserId: number): void {
    const target = this.users.findRecordById(targetUserId);
    if (!target) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }
    if (target.role === 'ADMIN' || targetUserId === actingAdminId) {
      throw new AppError(
        409,
        'ADMIN_DELETE_NOT_ALLOWED',
        'Administrator accounts cannot be deleted through the account manager.',
      );
    }
    this.users.delete(targetUserId);
    if (this.realtimeBus) {
      this.realtimeBus.emitUserUpdated({
        userId: targetUserId,
        deleted: true,
        role: target.role,
      });
    }
  }

  private withLuck(user: UserDTO): AdminUserDTO {
    const state = this.luck.get(user.id);
    return {
      ...user,
      luck: {
        accumulatedActiveSeconds: state?.accumulatedActiveSeconds ?? 0,
        luckFactor: computeLuckFactor(state?.accumulatedActiveSeconds ?? 0),
        lastAccessAt: state?.lastAccessAt ?? user.createdAt,
      },
    };
  }
}
