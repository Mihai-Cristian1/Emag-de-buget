import bcrypt from 'bcryptjs';
import jwt, { type JwtPayload } from 'jsonwebtoken';
import type { AppConfig } from '../config/env';
import type { Db } from '../db/connection';
import type { MailService } from '../mail/MailService';
import { buildVendorPendingEmail, buildWelcomeEmail } from '../mail/templates';
import { AppError } from '../middlewares/errorHandler';
import { LuckRepository } from '../repositories/luckRepository';
import { UserRepository, toUserDTO } from '../repositories/userRepository';
import type { AuthenticatedUser, LuckSummary, UserDTO } from '../types/domain';
import { computeLuckFactor } from '../utils/luck';
import { loginSchema, registerSchema } from '../validation/auth';

export interface AuthServiceOptions {
  db: Db;
  mail: MailService;
  config: Pick<AppConfig, 'jwtSecret'>;
  now?: () => Date;
  bcryptRounds?: number;
}

export interface AuthResponse {
  token: string;
  user: UserDTO;
}

export interface MeResponse {
  user: UserDTO;
  luck: LuckSummary;
}

export class AuthService {
  private readonly db: Db;
  private readonly users: UserRepository;
  private readonly luck: LuckRepository;
  private readonly mail: MailService;
  private readonly secret: string;
  private readonly now: () => Date;
  private readonly bcryptRounds: number;

  constructor(options: AuthServiceOptions) {
    this.db = options.db;
    this.users = new UserRepository(options.db);
    this.luck = new LuckRepository(options.db);
    this.mail = options.mail;
    this.secret = options.config.jwtSecret;
    this.now = options.now ?? (() => new Date());
    this.bcryptRounds = options.bcryptRounds ?? 10;
  }

  async register(rawInput: unknown): Promise<AuthResponse> {
    const parsed = registerSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid registration data.',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      );
    }

    const { username, email, password, role } = parsed.data;

    if (this.users.findRecordByEmail(email)) {
      throw new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    }
    if (this.users.findRecordByUsername(username)) {
      throw new AppError(409, 'USERNAME_TAKEN', 'This username is already taken.');
    }

    const nowIso = this.now().toISOString();
    const passwordHash = bcrypt.hashSync(password, this.bcryptRounds);
    const approvalStatus = role === 'CUSTOMER' ? 'APPROVED' : 'PENDING';

    const createUser = this.db.transaction((): UserDTO => {
      const user = this.users.create({
        username,
        email,
        passwordHash,
        role,
        approvalStatus,
        isActive: true,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      this.luck.create(user.id, nowIso);
      return user;
    });

    const user = createUser();
    const emailMessage =
      user.role === 'CUSTOMER'
        ? buildWelcomeEmail(user.username, user.email)
        : buildVendorPendingEmail(user.username, user.email);
    await this.mail.send(emailMessage);

    return { token: this.signToken(user), user };
  }

  login(rawInput: unknown): AuthResponse {
    const parsed = loginSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Invalid login data.',
        parsed.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      );
    }

    const { identifier, password } = parsed.data;
    const record = this.users.findRecordByIdentifier(identifier);
    if (!record || !bcrypt.compareSync(password, record.passwordHash)) {
      throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email/username or password.');
    }
    if (!record.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated.');
    }
    if (record.approvalStatus === 'REJECTED') {
      throw new AppError(403, 'ACCOUNT_REJECTED', 'This account registration was rejected.');
    }

    this.luck.touchAccess(record.id, this.now().toISOString());
    const user = toUserDTO(record);
    return { token: this.signToken(user), user };
  }

  me(userId: number): MeResponse {
    const user = this.users.findById(userId);
    if (!user) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User not found.');
    }

    let luckState = this.luck.get(userId);
    if (!luckState) {
      this.luck.create(userId, this.now().toISOString());
      luckState = this.luck.get(userId);
    }
    if (!luckState) {
      throw new AppError(500, 'LUCK_STATE_MISSING', 'Unable to load luck state.');
    }

    return {
      user,
      luck: {
        accumulatedActiveSeconds: luckState.accumulatedActiveSeconds,
        luckFactor: computeLuckFactor(luckState.accumulatedActiveSeconds),
        lastAccessAt: luckState.lastAccessAt,
      },
    };
  }

  authenticateToken(token: string): AuthenticatedUser {
    let payload: JwtPayload | string;
    try {
      payload = jwt.verify(token, this.secret);
    } catch {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid or expired authentication token.');
    }

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token.');
    }

    const userId = Number(payload.sub);
    if (!Number.isInteger(userId) || userId <= 0) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token.');
    }

    const user = this.users.findById(userId);
    if (!user) {
      throw new AppError(401, 'INVALID_TOKEN', 'Account no longer exists.');
    }
    if (!user.isActive) {
      throw new AppError(403, 'ACCOUNT_DISABLED', 'This account has been deactivated.');
    }
    if (user.approvalStatus === 'REJECTED') {
      throw new AppError(403, 'ACCOUNT_REJECTED', 'This account registration was rejected.');
    }

    return user;
  }

  private signToken(user: UserDTO): string {
    return jwt.sign({ role: user.role }, this.secret, {
      subject: String(user.id),
      expiresIn: 7 * 24 * 60 * 60,
    });
  }
}
