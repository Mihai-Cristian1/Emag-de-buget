import type { Db } from '../db/connection';
import type { ApprovalStatus, Role, UserDTO } from '../types/domain';

interface UserRow {
  id: number;
  username: string;
  email: string;
  password_hash: string;
  role: Role;
  approval_status: ApprovalStatus;
  is_active: number;
  created_at: string;
  updated_at: string;
}

export interface UserRecord extends UserDTO {
  passwordHash: string;
}

export interface CreateUserInput {
  username: string;
  email: string;
  passwordHash: string;
  role: Role;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

function mapRowToRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    approvalStatus: row.approval_status,
    isActive: row.is_active === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function toUserDTO(record: UserRecord): UserDTO {
  return {
    id: record.id,
    username: record.username,
    email: record.email,
    role: record.role,
    approvalStatus: record.approvalStatus,
    isActive: record.isActive,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  };
}

export class UserRepository {
  private readonly db: Db;

  constructor(db: Db) {
    this.db = db;
  }

  findById(id: number): UserDTO | null {
    const record = this.findRecordById(id);
    return record ? toUserDTO(record) : null;
  }

  findRecordById(id: number): UserRecord | null {
    const row = this.db.prepare('SELECT * FROM users WHERE id = ?').get(id) as
      | UserRow
      | undefined;
    return row ? mapRowToRecord(row) : null;
  }

  findRecordByEmail(email: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE email = ? COLLATE NOCASE')
      .get(email) as UserRow | undefined;
    return row ? mapRowToRecord(row) : null;
  }

  findRecordByUsername(username: string): UserRecord | null {
    const row = this.db
      .prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE')
      .get(username) as UserRow | undefined;
    return row ? mapRowToRecord(row) : null;
  }

  findRecordByIdentifier(identifier: string): UserRecord | null {
    const row = this.db
      .prepare(
        `SELECT * FROM users
         WHERE email = ? COLLATE NOCASE OR username = ? COLLATE NOCASE`,
      )
      .get(identifier, identifier) as UserRow | undefined;
    return row ? mapRowToRecord(row) : null;
  }

  create(input: CreateUserInput): UserDTO {
    const result = this.db
      .prepare(
        `INSERT INTO users
           (username, email, password_hash, role, approval_status, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.username,
        input.email,
        input.passwordHash,
        input.role,
        input.approvalStatus,
        input.isActive ? 1 : 0,
        input.createdAt,
        input.updatedAt,
      );

    const user = this.findById(Number(result.lastInsertRowid));
    if (!user) {
      throw new Error('Failed to load newly created user.');
    }
    return user;
  }

  listAll(): UserDTO[] {
    const rows = this.db.prepare('SELECT * FROM users ORDER BY id ASC').all() as UserRow[];
    return rows.map((row) => toUserDTO(mapRowToRecord(row)));
  }

  update(
    id: number,
    changes: {
      username?: string;
      email?: string;
      isActive?: boolean;
      approvalStatus?: ApprovalStatus;
    },
    updatedAt: string,
  ): UserDTO | null {
    const assignments: string[] = [];
    const values: Array<string | number> = [];

    if (changes.username !== undefined) {
      assignments.push('username = ?');
      values.push(changes.username);
    }
    if (changes.email !== undefined) {
      assignments.push('email = ?');
      values.push(changes.email);
    }
    if (changes.isActive !== undefined) {
      assignments.push('is_active = ?');
      values.push(changes.isActive ? 1 : 0);
    }
    if (changes.approvalStatus !== undefined) {
      assignments.push('approval_status = ?');
      values.push(changes.approvalStatus);
    }

    if (assignments.length === 0) {
      return this.findById(id);
    }

    assignments.push('updated_at = ?');
    values.push(updatedAt);
    values.push(id);

    this.db
      .prepare(`UPDATE users SET ${assignments.join(', ')} WHERE id = ?`)
      .run(...values);
    return this.findById(id);
  }

  delete(id: number): boolean {
    const result = this.db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return result.changes > 0;
  }

  countActiveAdmins(): number {
    const row = this.db
      .prepare(`SELECT COUNT(*) AS count FROM users WHERE role = 'ADMIN' AND is_active = 1`)
      .get() as { count: number };
    return row.count;
  }
}
