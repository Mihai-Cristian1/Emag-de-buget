import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MailError } from '../src/mail/MailService';
import { createTestContext, type TestContext } from './helpers';

describe('OutboxMailService', () => {
  let testContext: TestContext;

  beforeEach(() => {
    testContext = createTestContext();
  });

  afterEach(() => {
    testContext.cleanup();
  });

  it('persists an email and writes an .eml file to the outbox', async () => {
    const { mail, config } = testContext.context;
    const record = await mail.send({
      to: 'player@example.com',
      subject: 'Welcome to The One Stop Shop',
      text: 'Plain body',
      html: '<p>HTML body</p>',
      template: 'welcome',
    });

    expect(record.id).toBe(1);
    expect(record.status).toBe('SENT');
    expect(record.toEmail).toBe('player@example.com');
    expect(mail.list()).toHaveLength(1);
    expect(mail.get(record.id)?.subject).toBe('Welcome to The One Stop Shop');
    expect(mail.get(999)).toBeNull();

    const emlPath = path.join(config.mailOutboxDir, 'email-1.eml');
    expect(fs.existsSync(emlPath)).toBe(true);

    const eml = fs.readFileSync(emlPath, 'utf8');
    expect(eml).toContain('To: player@example.com');
    expect(eml).toContain('Subject: Welcome to The One Stop Shop');
    expect(eml).toContain('Plain body');
    expect(eml).toContain('<p>HTML body</p>');
  });

  it('rejects missing recipient or subject', async () => {
    const { mail } = testContext.context;

    await expect(
      mail.send({
        to: '',
        subject: 'Hi',
        text: 'x',
        html: '<p>x</p>',
        template: 'welcome',
      }),
    ).rejects.toBeInstanceOf(MailError);
  });
});
