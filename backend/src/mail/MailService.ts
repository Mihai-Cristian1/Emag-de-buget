export type EmailStatus = 'QUEUED' | 'SENT' | 'FAILED';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  template: string;
}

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

export interface MailService {
  send(message: MailMessage): Promise<EmailRecord>;
  list(): EmailRecord[];
  get(id: number): EmailRecord | null;
}

export class MailError extends Error {
  readonly code: string;

  constructor(code: string, message: string) {
    super(message);
    this.name = 'MailError';
    this.code = code;
  }
}
