import { FileText, MessageCircle, Package, Truck, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppLink, formatDate, formatInr, formatStatusLabel } from '../lib/format';
import type { Order } from '../types/api';

const CANCELLABLE = new Set(['PENDING', 'CONFIRMED', 'PROCESSING']);

export function OrdersPage() {
  const { config, user, authLoading } = useStore();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadOrders = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<Order[]>('/orders/my');
      setOrders(data || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) loadOrders();
  }, [user]);

  if (authLoading) {
    return <div className="max-w-6xl mx-auto px-4 py-16 text-sm text-neutral-500">Loading...</div>;
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }

  const handleRequestCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setFeedback(null);
    try {
      await apiRequest(`/orders/${encodeURIComponent(cancelTarget)}/cancel-request`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      setCancelTarget(null);
      setCancelReason('');
      setFeedback(`Cancellation request submitted for ${cancelTarget}.`);
      await loadOrders();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to submit cancellation request.');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="border-b border-neutral-200 pb-6">
        <h1 className="text-3xl font-bold text-brand-black">Order History</h1>
        <p className="mt-1 text-sm text-neutral-600">
          View receipts, live courier tracking, and pre-shipment cancellation requests.
        </p>
      </div>

      {feedback && (
        <div className="rounded-xl bg-blue-50 border border-blue-200 px-4 py-3 text-xs font-medium text-brand-blue">
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="h-48 rounded-2xl bg-neutral-100 animate-pulse" />
      ) : orders.length === 0 ? (
        <div className="rounded-3xl metallic-surface p-12 text-center space-y-3">
          <Package className="w-10 h-10 text-neutral-400 mx-auto" />
          <h2 className="text-xl font-semibold">No orders yet</h2>
          <p className="text-sm text-neutral-600">Orders placed while signed in will appear here automatically.</p>
          <Link to="/shop" className="inline-block mt-2 px-6 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold">
            Shop iPods
          </Link>
        </div>
      ) : (
        <div className="space-y-5">
          {orders.map((order) => {
            const hasPendingCancel = order.cancellationRequests.some((c) => c.status === 'PENDING');
            const canCancel = CANCELLABLE.has(order.orderStatus) && !hasPendingCancel;
            const waUrl = buildWhatsAppLink(
              config?.store.whatsappNumber || '919999999999',
              `Hi RetroPods Support, I need assistance with Order ${order.orderNumber}.`
            );

            return (
              <div key={order.id} className="rounded-2xl border border-neutral-200 bg-white p-6 shadow-subtle space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-4">
                  <div>
                    <span className="font-mono text-sm font-bold text-brand-black">
                      {order.orderNumber}
                    </span>
                    <p className="text-xs text-neutral-500">Placed on {formatDate(order.createdAt)}</p>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="px-3 py-1 rounded-full bg-brand-metallic text-brand-black">
                      {formatStatusLabel(order.orderStatus)}
                    </span>
                    <span className="px-3 py-1 rounded-full bg-blue-50 text-brand-blue">
                      {formatStatusLabel(order.paymentStatus)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  {order.items.map((item) => (
                    <div key={item.id} className="flex items-center justify-between text-sm">
                      <span>
                        <strong>{item.productNameSnapshot}</strong> ({item.storageSnapshot} /{' '}
                        {item.colorSnapshot}) × {item.quantity}
                      </span>
                      <span className="font-semibold tabular-nums">{formatInr(item.lineTotalInr)}</span>
                    </div>
                  ))}
                </div>

                <div className="grid sm:grid-cols-3 gap-3 text-xs bg-[#FBFBFD] rounded-xl p-3.5 border border-neutral-200/80">
                  <div>
                    <span className="text-neutral-500 block">Order Total</span>
                    <strong className="text-brand-black">{formatInr(order.totalAmountInr)}</strong>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Online Paid</span>
                    <strong className="text-emerald-700">{formatInr(order.onlinePaidInr)}</strong>
                  </div>
                  <div>
                    <span className="text-neutral-500 block">Remaining COD</span>
                    <strong className="text-brand-orange">{formatInr(order.codRemainingInr)}</strong>
                  </div>
                </div>

                {order.cancellationRequests.length > 0 && (
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 text-xs">
                    <strong>Latest Cancellation Request: </strong>
                    {order.cancellationRequests[0].status} — {order.cancellationRequests[0].reason}
                    {order.cancellationRequests[0].adminNote
                      ? ` (${order.cancellationRequests[0].adminNote})`
                      : ''}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link
                    to={`/track/${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-blue text-white text-xs font-semibold"
                  >
                    <Truck className="w-3.5 h-3.5" /> Track Order
                  </Link>
                  <Link
                    to={`/receipt/${encodeURIComponent(order.orderNumber)}`}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-neutral-300 text-xs font-semibold"
                  >
                    <FileText className="w-3.5 h-3.5" /> View Receipt
                  </Link>
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => setCancelTarget(order.orderNumber)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-300 text-red-700 hover:bg-red-50 text-xs font-semibold"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Request Cancellation
                    </button>
                  )}
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold"
                  >
                    <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Support
                  </a>
                </div>

                {cancelTarget === order.orderNumber && (
                  <form onSubmit={handleRequestCancel} className="pt-3 border-t border-neutral-200 space-y-2">
                    <textarea
                      required
                      minLength={5}
                      value={cancelReason}
                      onChange={(e) => setCancelReason(e.target.value)}
                      placeholder="Reason for pre-shipment cancellation..."
                      className="w-full px-3.5 py-2 text-xs rounded-xl border border-neutral-300"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-full bg-red-600 text-white text-xs font-semibold"
                      >
                        Submit Request
                      </button>
                      <button
                        type="button"
                        onClick={() => setCancelTarget(null)}
                        className="px-4 py-2 rounded-full border border-neutral-300 text-xs"
                      >
                        Dismiss
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
