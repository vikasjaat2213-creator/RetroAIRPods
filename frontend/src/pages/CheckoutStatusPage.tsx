import { CheckCircle2, Clock, FileText, Package, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatInr, formatStatusLabel } from '../lib/format';
import type { Order } from '../types/api';

export function CheckoutStatusPage() {
  const [searchParams] = useSearchParams();
  const { clearCart } = useStore();
  const orderNumber = searchParams.get('orderNumber') || '';
  const gatewayOrderId = searchParams.get('order_id') || '';
  const guestToken = searchParams.get('token') || '';

  const [order, setOrder] = useState<Order | null>(null);
  const [statusMessage, setStatusMessage] = useState('Verifying payment with gateway...');
  const [state, setState] = useState<'loading' | 'paid' | 'pending' | 'failed'>('loading');

  useEffect(() => {
    let active = true;
    async function verifyAndLoad() {
      try {
        if (gatewayOrderId) {
          const verify = await apiRequest<{ paid: boolean; message?: string }>('/payments/verify', {
            method: 'POST',
            body: JSON.stringify({ gatewayOrderId }),
          });
          if (!active) return;
          if (verify.paid) {
            setState('paid');
            setStatusMessage('Payment verified & inventory reserved.');
            await clearCart().catch(() => {});
          } else {
            setState('pending');
            setStatusMessage(verify.message || 'Payment verification is pending.');
          }
        }

        if (orderNumber) {
          const tokenQs = guestToken ? `?token=${encodeURIComponent(guestToken)}` : '';
          const orderRes = await apiRequest<{ order: Order }>(
            `/orders/${encodeURIComponent(orderNumber)}${tokenQs}`
          );
          if (!active) return;
          setOrder(orderRes.order);
          if (
            ['ADVANCE_PAID', 'FULLY_PAID', 'COD_BALANCE_PENDING'].includes(
              orderRes.order.paymentStatus
            )
          ) {
            setState('paid');
            setStatusMessage('Payment confirmed & order queued for processing.');
          } else if (orderRes.order.orderStatus === 'CANCELLED') {
            setState('failed');
            setStatusMessage('Order was cancelled or payment failed.');
          }
        }
      } catch (err) {
        if (!active) return;
        setState('failed');
        setStatusMessage(err instanceof Error ? err.message : 'Unable to verify payment status.');
      }
    }
    verifyAndLoad();
    return () => {
      active = false;
    };
  }, [gatewayOrderId, orderNumber, guestToken, clearCart]);

  const tokenQs = guestToken ? `?token=${encodeURIComponent(guestToken)}` : '';

  return (
    <div className="max-w-2xl mx-auto px-4 py-16">
      <div className="rounded-3xl border border-neutral-200 bg-white p-8 shadow-subtle text-center space-y-5">
        {state === 'loading' && <Clock className="w-12 h-12 text-brand-blue mx-auto animate-spin" />}
        {state === 'paid' && <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />}
        {state === 'pending' && <Clock className="w-14 h-14 text-amber-500 mx-auto" />}
        {state === 'failed' && <XCircle className="w-14 h-14 text-red-600 mx-auto" />}

        <div>
          <p className="text-xs font-mono uppercase tracking-widest text-neutral-500">
            Order {orderNumber || 'Status'}
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-brand-black">
            {state === 'paid'
              ? 'Order Confirmed'
              : state === 'pending'
                ? 'Awaiting Payment Confirmation'
                : state === 'failed'
                  ? 'Payment Verification Failed'
                  : 'Confirming Payment...'}
          </h1>
          <p className="mt-2 text-sm text-neutral-600">{statusMessage}</p>
        </div>

        {order && (
          <div className="text-left rounded-2xl bg-[#FBFBFD] border border-neutral-200 p-5 space-y-2 text-xs">
            <div className="flex justify-between">
              <span className="text-neutral-500">Order Status</span>
              <span className="font-semibold">{formatStatusLabel(order.orderStatus)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Payment Status</span>
              <span className="font-semibold">{formatStatusLabel(order.paymentStatus)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-500">Online Paid</span>
              <span className="font-semibold">{formatInr(order.onlinePaidInr)}</span>
            </div>
            {order.codRemainingInr > 0 && (
              <div className="flex justify-between text-brand-orange font-semibold">
                <span>Remaining COD at Delivery</span>
                <span>{formatInr(order.codRemainingInr)}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          {orderNumber && (
            <>
              <Link
                to={`/track/${encodeURIComponent(orderNumber)}${tokenQs}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-blue text-white text-xs font-semibold"
              >
                <Package className="w-4 h-4" /> Track Order
              </Link>
              <Link
                to={`/receipt/${encodeURIComponent(orderNumber)}${tokenQs}`}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white border border-neutral-300 text-brand-black text-xs font-semibold"
              >
                <FileText className="w-4 h-4" /> View Order Receipt
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
