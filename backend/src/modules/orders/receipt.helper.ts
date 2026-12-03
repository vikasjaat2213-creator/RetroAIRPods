import { prisma } from '../../db/prisma.js';
import { NotFoundError } from '../../utils/errors.js';

export async function buildOrderReceipt(orderNumber: string) {
  const [order, settings] = await Promise.all([
    prisma.order.findUnique({
      where: { orderNumber: orderNumber.toUpperCase() },
      include: {
        items: true,
        payments: {
          select: {
            id: true,
            provider: true,
            environment: true,
            gatewayOrderId: true,
            gatewayPaymentId: true,
            amountInr: true,
            currency: true,
            purpose: true,
            status: true,
            paidAt: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        },
        timelineEvents: { orderBy: { createdAt: 'asc' } },
      },
    }),
    prisma.storeSettings.findUnique({ where: { id: 'default' } }),
  ]);

  if (!order) throw new NotFoundError('Order not found.');

  // Never invent or display a GSTIN or label receipts as GST tax invoices unless GST is configured
  const hasValidGst = Boolean(order.gstApplied && order.gstinUsed);
  return {
    receiptTitle: hasValidGst ? 'TAX INVOICE' : 'ORDER RECEIPT',
    isGstInvoice: hasValidGst,
    gstin: hasValidGst ? order.gstinUsed : null,
    legalBusinessName: hasValidGst ? settings?.gstLegalName ?? null : null,
    storeName: settings?.storeName ?? 'RetroPods',
    warehouseCity: settings?.warehouseCity ?? 'Delhi',
    warehouseAddress: settings?.warehouseAddress ?? 'New Delhi, India',
    supportEmail: settings?.supportEmail ?? 'support@retropods.in',
    whatsappNumber: settings?.whatsappNumber ?? '',
    gstNotice: hasValidGst
      ? null
      : 'Standard commercial order receipt (Business is not currently GST registered; no GST charged).',
    order,
  };
}
