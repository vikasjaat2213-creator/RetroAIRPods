import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { prisma } from '../../db/prisma.js';
import { EmailService } from './email.service.js';
import { WhatsAppService } from './whatsapp.service.js';

export type OrderNotificationEvent =
  | 'ORDER_CREATED'
  | 'PAYMENT_CONFIRMED'
  | 'ORDER_SHIPPED'
  | 'ORDER_DELIVERED'
  | 'CANCELLATION_UPDATED';

interface OrderNotificationContext {
  id: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  paymentMethod: string;
  totalAmountInr: number;
  onlinePaidInr: number;
  codRemainingInr: number;
  courierCompany?: string | null;
  trackingId?: string | null;
  trackingUrl?: string | null;
}

const emailService = new EmailService();
const whatsappService = new WhatsAppService();

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildMessages(
  event: OrderNotificationEvent,
  order: OrderNotificationContext,
  extraMessage?: string
) {
  const trackUrl = `${env.APP_URL}/track/${encodeURIComponent(order.orderNumber)}`;
  const safeName = escapeHtml(order.customerName);

  switch (event) {
    case 'ORDER_CREATED':
      return {
        subject: `RetroPods Order ${order.orderNumber} Created`,
        text: `Hi ${order.customerName}, your RetroPods order ${order.orderNumber} for ₹${order.totalAmountInr} has been created and is awaiting payment verification. Track here: ${trackUrl}`,
        html: `<p>Hi ${safeName},</p><p>Your RetroPods order <strong>${order.orderNumber}</strong> (Total: ₹${order.totalAmountInr}) has been initiated and is awaiting payment confirmation.</p><p><a href="${trackUrl}">Track your order</a></p>`,
        wa: `RetroPods: Hi ${order.customerName}, order ${order.orderNumber} (₹${order.totalAmountInr}) is initiated and awaiting payment verification. Track: ${trackUrl}`,
      };
    case 'PAYMENT_CONFIRMED':
      return {
        subject: `Payment Confirmed — RetroPods Order ${order.orderNumber}`,
        text: `Hi ${order.customerName}, payment of ₹${order.onlinePaidInr} is verified for RetroPods order ${order.orderNumber}.${order.codRemainingInr > 0 ? ` Remaining COD due on delivery: ₹${order.codRemainingInr}.` : ''} Track: ${trackUrl}`,
        html: `<p>Hi ${safeName},</p><p>Thank you! We verified your payment of <strong>₹${order.onlinePaidInr}</strong> for order <strong>${order.orderNumber}</strong>.</p>${order.codRemainingInr > 0 ? `<p>Remaining Cash on Delivery payable upon arrival: <strong>₹${order.codRemainingInr}</strong>.</p>` : ''}<p><a href="${trackUrl}">Track order status</a></p>`,
        wa: `RetroPods: Payment confirmed (₹${order.onlinePaidInr}) for order ${order.orderNumber}.${order.codRemainingInr > 0 ? ` Balance due on delivery: ₹${order.codRemainingInr}.` : ''} Track: ${trackUrl}`,
      };
    case 'ORDER_SHIPPED':
      return {
        subject: `Shipped — RetroPods Order ${order.orderNumber}`,
        text: `Hi ${order.customerName}, your RetroPods order ${order.orderNumber} has shipped via ${order.courierCompany ?? 'Courier'} (Tracking ID: ${order.trackingId ?? 'N/A'}). ${order.trackingUrl ? `Courier link: ${order.trackingUrl}` : ''}`,
        html: `<p>Hi ${safeName},</p><p>Great news! Order <strong>${order.orderNumber}</strong> has been dispatched from our Delhi workshop.</p><p>Courier: <strong>${escapeHtml(order.courierCompany ?? 'Courier')}</strong><br/>Tracking ID: <strong>${escapeHtml(order.trackingId ?? 'Pending')}</strong></p>${order.trackingUrl ? `<p><a href="${escapeHtml(order.trackingUrl)}">Track with courier</a></p>` : ''}`,
        wa: `RetroPods: Order ${order.orderNumber} shipped via ${order.courierCompany ?? 'Courier'}. Tracking ID: ${order.trackingId ?? 'N/A'}. ${order.trackingUrl ?? trackUrl}`,
      };
    case 'ORDER_DELIVERED':
      return {
        subject: `Delivered — RetroPods Order ${order.orderNumber}`,
        text: `Hi ${order.customerName}, your RetroPods order ${order.orderNumber} has been delivered. Enjoy your iPod! You can now share a verified buyer review on RetroPods.`,
        html: `<p>Hi ${safeName},</p><p>Your RetroPods order <strong>${order.orderNumber}</strong> has been marked <strong>Delivered</strong>. Enjoy your classic audio experience!</p>`,
        wa: `RetroPods: Order ${order.orderNumber} has been delivered. Thank you for choosing RetroPods!`,
      };
    case 'CANCELLATION_UPDATED':
      return {
        subject: `Cancellation Update — RetroPods Order ${order.orderNumber}`,
        text: `Hi ${order.customerName}, update on your cancellation request for order ${order.orderNumber}: ${extraMessage ?? 'Reviewed by admin.'}`,
        html: `<p>Hi ${safeName},</p><p>Update regarding cancellation for order <strong>${order.orderNumber}</strong>:</p><p>${escapeHtml(extraMessage ?? 'Your request has been processed.')}</p>`,
        wa: `RetroPods: Cancellation update for ${order.orderNumber} — ${extraMessage ?? 'Processed by admin.'}`,
      };
  }
}

export async function dispatchOrderNotifications(
  event: OrderNotificationEvent,
  order: OrderNotificationContext,
  extraMessage?: string
) {
  const msg = buildMessages(event, order, extraMessage);

  const [emailResult, waResult] = await Promise.all([
    emailService.send({
      to: order.customerEmail,
      subject: msg.subject,
      html: msg.html,
      text: msg.text,
    }),
    whatsappService.sendTextMessage(order.customerPhone, msg.wa),
  ]);

  try {
    await prisma.notificationLog.createMany({
      data: [
        {
          orderId: order.id,
          channel: 'EMAIL',
          eventType: event,
          recipient: order.customerEmail,
          status: emailResult.status,
          providerMessageId: emailResult.messageId ?? null,
          errorMessage: emailResult.error ?? null,
        },
        {
          orderId: order.id,
          channel: 'WHATSAPP',
          eventType: event,
          recipient: order.customerPhone,
          status: waResult.status,
          providerMessageId: waResult.messageId ?? null,
          errorMessage: waResult.error ?? null,
        },
      ],
    });
  } catch (err) {
    logger.warn('Failed to persist notification logs', {
      orderId: order.id,
      error: err instanceof Error ? err.message : String(err),
    });
  }

  return { email: emailResult, whatsapp: waResult };
}
