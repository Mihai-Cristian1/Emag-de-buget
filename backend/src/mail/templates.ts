import type { OrderDTO } from '../types/order';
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

function formatEuro(cents: number): string {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const euros = Math.floor(absolute / 100);
  const remainder = String(absolute % 100).padStart(2, '0');
  return `${sign}€${euros}.${remainder}`;
}

export function buildOrderConfirmationEmail(
  user: { username: string; email: string },
  order: OrderDTO,
): MailMessage {
  const safeUsername = escapeHtml(user.username);

  const textLines = [
    `Hi ${user.username},`,
    '',
    `Thank you for your order #${order.id}. Your mock payment was successful and your order is now pending delivery.`,
    '',
    `Order #${order.id} — ${order.status}`,
    `Placed: ${order.paidAt}`,
    `Estimated delivery: ${order.deliversAt}`,
    '',
  ];

  const htmlItems: string[] = [];

  for (const item of order.items) {
    const keysLine = item.keys.join(', ');
    textLines.push(
      `${item.titleSnapshot} (${item.platformSnapshot}) — ${item.shopName}`,
      `  Quantity: ${item.quantity}`,
      `  Unit price: ${formatEuro(item.basePriceCents)} base + ${formatEuro(item.taxCents)} tax + ${formatEuro(item.marginCents)} margin = ${formatEuro(item.finalPriceCents)}`,
      `  Item total: ${formatEuro(item.itemTotalCents)}`,
      `  Keys: ${keysLine || '(pending)'}`,
      '',
    );

    htmlItems.push(
      `<li><strong>${escapeHtml(item.titleSnapshot)}</strong> (${escapeHtml(item.platformSnapshot)}) — ${escapeHtml(item.shopName)}<br>` +
        `Quantity: ${item.quantity} · Unit: ${escapeHtml(formatEuro(item.finalPriceCents))} · Item total: ${escapeHtml(formatEuro(item.itemTotalCents))}<br>` +
        `Keys: <code>${escapeHtml(keysLine)}</code></li>`,
    );
  }

  textLines.push(
    `Subtotal: ${formatEuro(order.subtotalCents)}`,
    `Tax: ${formatEuro(order.taxCents)}`,
    `Margin: ${formatEuro(order.marginCents)}`,
    `Total: ${formatEuro(order.totalCents)}`,
    '',
    'You can track the delivery status in your order history.',
    '',
    'The One Stop Shop',
  );

  return {
    to: user.email,
    subject: `Order #${order.id} confirmed — The One Stop Shop`,
    template: 'order_confirmation',
    text: textLines.join('\n'),
    html:
      `<p>Hi ${safeUsername},</p>` +
      `<p>Thank you for your order <strong>#${order.id}</strong>. Your mock payment was successful and your order is pending delivery.</p>` +
      `<ul>${htmlItems.join('')}</ul>` +
      `<p>Subtotal: ${escapeHtml(formatEuro(order.subtotalCents))}<br>` +
      `Tax: ${escapeHtml(formatEuro(order.taxCents))}<br>` +
      `Margin: ${escapeHtml(formatEuro(order.marginCents))}<br>` +
      `<strong>Total: ${escapeHtml(formatEuro(order.totalCents))}</strong></p>` +
      `<p>Estimated delivery: ${escapeHtml(order.deliversAt)}. Track the status in your order history.</p>` +
      `<p>The One Stop Shop</p>`,
  };
}
