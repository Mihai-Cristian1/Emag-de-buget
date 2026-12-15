import type { MailMessage } from './MailService';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    switch (character) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      case "'":
        return '&#39;';
      default:
        return character;
    }
  });
}

export function buildWelcomeEmail(username: string, to: string): MailMessage {
  const safeUsername = escapeHtml(username);
  return {
    to,
    subject: 'Welcome to The One Stop Shop',
    template: 'welcome',
    text: `Hi ${username},\n\nYour customer account on The One Stop Shop is ready. Browse game keys, watch your personalized prices, and enjoy the hunt for a great deal.\n\nHappy shopping!`,
    html: `<p>Hi ${safeUsername},</p><p>Your customer account on <strong>The One Stop Shop</strong> is ready. Browse game keys, watch your personalized prices, and enjoy the hunt for a great deal.</p><p>Happy shopping!</p>`,
  };
}

export function buildVendorPendingEmail(username: string, to: string): MailMessage {
  const safeUsername = escapeHtml(username);
  return {
    to,
    subject: 'Vendor registration received — The One Stop Shop',
    template: 'vendor_pending',
    text: `Hi ${username},\n\nWe received your vendor registration for The One Stop Shop. An administrator must approve your account before you can manage your shop and listings. You will be able to access vendor tools once approved.\n\nThank you for joining us!`,
    html: `<p>Hi ${safeUsername},</p><p>We received your vendor registration for <strong>The One Stop Shop</strong>. An administrator must approve your account before you can manage your shop and listings.</p><p>You will be able to access vendor tools once approved.</p><p>Thank you for joining us!</p>`,
  };
}
