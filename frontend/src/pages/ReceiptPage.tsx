import { Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { RetroPodsLogo } from '../components/RetroPodsLogo';
import { apiRequest } from '../lib/api';
import { formatCondition, formatDate, formatInr, formatStatusLabel } from '../lib/format';
import type { Order } from '../types/api';

interface ReceiptPayload {
  receiptTitle: string;
  isGstInvoice: boolean;
  gstin: string | null;
  legalBusinessName: string | null;
  storeName: string;
  warehouseCity: string;
  warehouseAddress: string;
  supportEmail: string;
  whatsappNumber: string;
  gstNotice: string | null;
  order: Order;
}

export function ReceiptPage({ adminMode = false }: { adminMode?: boolean }) {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') || '';

  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!orderNumber) return;
    const path = adminMode
      ? `/admin/orders/${encodeURIComponent(orderNumber)}/receipt`
      : `/orders/${encodeURIComponent(orderNumber)}/receipt${
          token ? `?token=${encodeURIComponent(token)}` : ''
        }`;

    apiRequest<ReceiptPayload>(path)
      .then(setReceipt)
      .catch((err) => setError(err instanceof Error ? err.message : 'Unable to load receipt.'));
  }, [orderNumber, token, adminMode]);

  if (error) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center text-sm text-red-700">{error}</div>
    );
  }
  if (!receipt) {
    return <div className="max-w-2xl mx-auto px-4 py-16 text-center text-sm">Loading receipt...</div>;
  }

  const { order } = receipt;

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <div className="flex justify-end no-print">
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
        >
          <Printer className="w-4 h-4" /> Print / Save PDF Receipt
        </button>
      </div>

      <div className="rounded-2xl border border-neutral-300 bg-white p-8 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-neutral-200 pb-6">
          <div className="space-y-1.5">
            <RetroPodsLogo size="sm" />
            <p className="text-xs text-neutral-600">{receipt.warehouseAddress}</p>
            <p className="text-xs text-neutral-600">Support Email: {receipt.supportEmail}</p>
            {receipt.isGstInvoice && receipt.gstin && (
              <p className="text-xs font-mono font-semibold text-brand-black">
                GSTIN: {receipt.gstin} ({receipt.legalBusinessName})
              </p>
            )}
          </div>
          <div className="text-right space-y-1">
            <h1 className="text-xl font-extrabold tracking-wide text-brand-black">
              {receipt.receiptTitle}
            </h1>
            <p className="text-xs font-mono font-semibold">{order.orderNumber}</p>
            <p className="text-xs text-neutral-500">Date: {formatDate(order.createdAt)}</p>
          </div>
        </div>

        <div className="grid sm:grid-cols-2 gap-6 text-xs">
          <div className="space-y-1">
            <p className="font-bold uppercase tracking-wider text-neutral-500">Billed / Shipped To</p>
            <p className="font-semibold text-sm text-brand-black">{order.customerName}</p>
            <p>{order.shippingLine1}</p>
            {order.shippingLine2 && <p>{order.shippingLine2}</p>}
            <p>
              {order.shippingCity}, {order.shippingState} — {order.shippingPinCode}
            </p>
            <p>
              {order.customerEmail} • +{order.customerPhone}
            </p>
          </div>
          <div className="space-y-1 sm:text-right">
            <p className="font-bold uppercase tracking-wider text-neutral-500">Payment Summary</p>
            <p>Method: {order.paymentMethod === 'COD' ? 'Cash on Delivery (Advance Paid Online)' : 'Full Online Payment'}</p>
            <p>Order Status: {formatStatusLabel(order.orderStatus)}</p>
            <p>Payment Status: {formatStatusLabel(order.paymentStatus)}</p>
          </div>
        </div>

        <table className="w-full text-xs border-collapse">
          <thead>
            <tr className="border-y border-neutral-300 text-left text-neutral-600">
              <th className="py-2.5">Item &amp; Condition</th>
              <th className="py-2.5 text-center">Qty</th>
              <th className="py-2.5 text-right">Unit Price</th>
              <th className="py-2.5 text-right">Amount</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-200">
            {order.items.map((item) => (
              <tr key={item.id}>
                <td className="py-3 pr-2">
                  <p className="font-semibold text-brand-black">{item.productNameSnapshot}</p>
                  <p className="text-neutral-600">
                    {item.storageSnapshot} • {item.colorSnapshot} •{' '}
                    {formatCondition(item.conditionSnapshot)} • SKU: {item.skuSnapshot}
                  </p>
                </td>
                <td className="py-3 text-center tabular-nums">{item.quantity}</td>
                <td className="py-3 text-right tabular-nums">{formatInr(item.unitPriceInr)}</td>
                <td className="py-3 text-right font-semibold tabular-nums">
                  {formatInr(item.lineTotalInr)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="border-t border-neutral-200 pt-4 flex justify-end">
          <div className="w-full sm:w-72 space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-600">Product Subtotal</span>
              <span className="tabular-nums">{formatInr(order.subtotalInr)}</span>
            </div>
            {order.onlineDiscountInr > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Full Online Payment Discount</span>
                <span className="tabular-nums">−{formatInr(order.onlineDiscountInr)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-neutral-600">Shipping Fee</span>
              <span className="tabular-nums">{formatInr(order.shippingFeeInr)}</span>
            </div>
            <div className="flex justify-between font-bold text-sm border-t border-neutral-200 pt-2">
              <span>Order Total</span>
              <span className="tabular-nums">{formatInr(order.totalAmountInr)}</span>
            </div>
            <div className="flex justify-between text-brand-blue font-semibold">
              <span>Paid Online</span>
              <span className="tabular-nums">{formatInr(order.onlinePaidInr)}</span>
            </div>
            {order.codRemainingInr > 0 && (
              <div className="flex justify-between text-brand-orange font-semibold">
                <span>Remaining COD Balance</span>
                <span className="tabular-nums">{formatInr(order.codRemainingInr)}</span>
              </div>
            )}
          </div>
        </div>

        {receipt.gstNotice && (
          <p className="text-[11px] text-neutral-500 border-t border-neutral-200 pt-4">
            {receipt.gstNotice}
          </p>
        )}
      </div>
    </div>
  );
}
