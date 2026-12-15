import fs from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import type { Db } from '../db/connection';
import {
  MailError,
  type EmailRecord,
  type EmailStatus,
  type MailMessage,
  type MailService,
} from './MailService';

interface EmailRow {
  id: number;
  to_email: string;
  subject: string;
  body_text: string;
  body_html: string;
  template: string;
  status: EmailStatus;
  created_at: string;
}

export interface OutboxMailOptions {
  db: Db;
  outboxDir: string;
  from?: string;
}

function sanitizeHeader(value: string): string {
  return value.replace(/[\r\n]+/g, ' ').trim();
}

function toRecord(row: EmailRow): EmailRecord {
  return {
    id: row.id,
    toEmail: row.to_email,
    subject: row.subject,
    bodyText: row.body_text,
    bodyHtml: row.body_html,
    template: row.template,
    status: row.status,
    createdAt: row.created_at,
  };
}

export class OutboxMailService implements MailService {
  private readonly db: Db;
  private readonly outboxDir: string;
  private readonly from: string;

  constructor(options: OutboxMailOptions) {
    this.db = options.db;
    this.outboxDir = options.outboxDir;
    this.from = options.from ?? 'The One Stop Shop <no-reply@onestopshop.local>';
    fs.mkdirSync(this.outboxDir, { recursive: true });
  }

  async send(message: MailMessage): Promise<EmailRecord> {
    const to = sanitizeHeader(message.to);
    const subject = sanitizeHeader(message.subject);

    if (!to || !subject) {
      throw new MailError('INVALID_EMAIL', 'Email recipient and subject are required.');
    }

    const createdAt = new Date().toISOString();
    const insert = this.db
      .prepare(
        `INSERT INTO emails (to_email, subject, body_text, body_html, template, status, created_at)
         VALUES (?, ?, ?, ?, ?, 'QUEUED', ?)`,
      )
      .run(to, subject, message.text, message.html, message.template, createdAt);

    const id = Number(insert.lastInsertRowid);

    try {
      const eml = this.buildEml(to, subject, message.text, message.html);
      const filename = `email-${id}.eml`;
      fs.writeFileSync(path.join(this.outboxDir, filename), eml, 'utf8');
      this.db.prepare(`UPDATE emails SET status = 'SENT' WHERE id = ?`).run(id);
    } catch (error) {
      this.db.prepare(`UPDATE emails SET status = 'FAILED' WHERE id = ?`).run(id);
      throw error;
    }

    const record = this.get(id);
    if (!record) {
      throw new MailError('EMAIL_NOT_FOUND', `Email ${id} was not found after sending.`);
    }
    return record;
  }

  list(): EmailRecord[] {
    const rows = this.db
      .prepare('SELECT * FROM emails ORDER BY id DESC')
      .all() as EmailRow[];
    return rows.map(toRecord);
  }

  get(id: number): EmailRecord | null {
    const row = this.db
      .prepare('SELECT * FROM emails WHERE id = ?')
      .get(id) as EmailRow | undefined;
    return row ? toRecord(row) : null;
  }

  private buildEml(to: string, subject: string, text: string, html: string): string {
    const boundary = `----onestopshop-${randomUUID()}`;
    const normalizedText = text.replace(/\r?\n/g, '\r\n');
    const normalizedHtml = html.replace(/\r?\n/g, '\r\n');

    return [
      `From: ${sanitizeHeader(this.from)}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      `Date: ${new Date().toUTCString()}`,
      'MIME-Version: 1.0',
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      '',
      `--${boundary}`,
      'Content-Type: text/plain; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      normalizedText,
      '',
      `--${boundary}`,
      'Content-Type: text/html; charset=UTF-8',
      'Content-Transfer-Encoding: 8bit',
      '',
      normalizedHtml,
      '',
      `--${boundary}--`,
      '',
    ].join('\r\n');
  }
}
