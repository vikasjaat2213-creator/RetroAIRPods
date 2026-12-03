import {
  CheckCircle2,
  ExternalLink,
  FileText,
  MessageCircle,
  Search,
  Truck,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { buildWhatsAppLink, formatDate, formatInr, formatStatusLabel } from '../lib/format';
import type { Order } from '../types/api';

interface TrackingStage {
  key: string;
  label: string;
  completed: boolean;
  current: boolean;
}

export function TrackOrderPage() {
  const { orderNumber: routeOrderNumber } = useParams<{ orderNumber?: string }>();
  const [searchParams] = useSearchParams();
  const { config, user } = useStore();

  const token = searchParams.get('token') || '';
  const [lookupNumber, setLookupNumber] = useState(routeOrderNumber || '');
  const [lookupContact, setLookupContact] = useState('');

  const [order, setOrder] = useState<Order | null>(null);
  const [stages, setStages] = useState<TrackingStage[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!routeOrderNumber || (!user && !token)) return;
    setLoading(true);
    setError(null);
    const qs = token ? `?token=${encodeURIComponent(token)}` : '';
    apiRequest<{ order: Order; trackingStages: TrackingStage[] }>(
      `/orders/${encodeURIComponent(routeOrderNumber)}${qs}`
    )
      .then((res) => {
        setOrder(res.order);
        setStages(res.trackingStages);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load order.');
      })
      .finally(() => setLoading(false));
  }, [routeOrderNumber, user, token]);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ order: Order; trackingStages: TrackingStage[] }>(
        '/orders/track-lookup',
        {
          method: 'POST',
          body: JSON.stringify({ orderNumber: lookupNumber, contact: lookupContact }),
        }
      );
      setOrder(res.order);
      setStages(res.trackingStages);
    } catch (err) {
      setOrder(null);
      setError(err instanceof Error ? err.message : 'Order not found.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="text-center space-y-2">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
          Live Fulfillment
        </p>
        <h1 className="text-3xl font-bold text-brand-black">Order Tracking</h1>
        <p className="text-sm text-neutral-600">
          Enter your RetroPods Order Number and registered Email or Mobile Number to track your
          iPod.
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-5 grid sm:grid-cols-12 gap-3"
      >
        <input
          required
          value={lookupNumber}
          onChange={(e) => setLookupNumber(e.target.value)}
          placeholder="Order Number (e.g. RP-20261202-...)"
          className="sm:col-span-5 px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white font-mono"
        />
        <input
          required
          value={lookupContact}
          onChange={(e) => setLookupContact(e.target.value)}
          placeholder="Email or 10-digit Mobile"
          className="sm:col-span-5 px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white"
        />
        <button
          type="submit"
          disabled={loading}
          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-brand-blue text-white text-xs font-semibold"
        >
          <Search className="w-4 h-4" /> Track
        </button>
      </form>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-xs text-red-700 font-medium">
          {error}
        </div>
      )}

      {order && (
        <div className="rounded-3xl border border-neutral-200 bg-white p-6 sm:p-8 shadow-subtle space-y-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-200 pb-5">
            <div>
              <span className="font-mono text-lg font-bold text-brand-black">
                {order.orderNumber}
              </span>
              <p className="text-xs text-neutral-500">
                Placed {formatDate(order.createdAt)} • Destination: {order.shippingCity},{' '}
                {order.shippingState} ({order.shippingPinCode})
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Link
                to={`/receipt/${encodeURIComponent(order.orderNumber)}${
                  token ? `?token=${encodeURIComponent(token)}` : ''
                }`}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-neutral-300 text-xs font-semibold"
              >
                <FileText className="w-3.5 h-3.5" /> Receipt
              </Link>
              <a
                href={buildWhatsAppLink(
                  config?.store.whatsappNumber || '919999999999',
                  `Hi RetroPods, checking tracking status for Order ${order.orderNumber}.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-600 text-white text-xs font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Support
              </a>
            </div>
          </div>

          {order.orderStatus === 'CANCELLED' ? (
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 flex items-center gap-3 text-sm text-red-800">
              <XCircle className="w-6 h-6 shrink-0" />
              <div>
                <p className="font-bold">Order Cancelled</p>
                <p className="text-xs">
                  Payment Status: {formatStatusLabel(order.paymentStatus)}
                  {order.refundedAmountInr > 0
                    ? ` • Refunded: ${formatInr(order.refundedAmountInr)}`
                    : ''}
                </p>
              </div>
            </div>
          ) : (
            /* 6-Stage Visual Timeline */
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              {stages.map((stage, idx) => (
                <div
                  key={stage.key}
                  className={`rounded-2xl p-3 border text-center transition-all ${
                    stage.completed
                      ? 'border-brand-blue bg-blue-50/60 text-brand-black'
                      : 'border-neutral-200 bg-neutral-50 text-neutral-400'
                  }`}
                >
                  <div className="flex justify-center mb-1.5">
                    <CheckCircle2
                      className={`w-5 h-5 ${
                        stage.completed ? 'text-brand-blue' : 'text-neutral-300'
                      }`}
                    />
                  </div>
                  <p className="text-[10px] font-mono">0{idx + 1}</p>
                  <p className="text-xs font-semibold mt-0.5 leading-tight">{stage.label}</p>
                </div>
              ))}
            </div>
          )}

          {/* Courier Details */}
          {(order.courierCompany || order.trackingId) && (
            <div className="rounded-2xl metallic-surface p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1 text-xs">
                <p className="inline-flex items-center gap-1.5 font-bold text-sm text-brand-black">
                  <Truck className="w-4 h-4 text-brand-blue" /> Courier Dispatch Information
                </p>
                <p>
                  Courier Partner: <strong>{order.courierCompany}</strong>
                </p>
                <p>
                  Tracking ID: <strong className="font-mono">{order.trackingId}</strong>
                </p>
                {order.shippedAt && <p>Shipped Date: {formatDate(order.shippedAt)}</p>}
              </div>
              {order.trackingUrl && (
                <a
                  href={order.trackingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-full bg-brand-black text-white text-xs font-semibold"
                >
                  Open Courier Tracking <ExternalLink className="w-3.5 h-3.5" />
                </a>
              )}
            </div>
          )}

          {/* Activity Log */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-brand-black">Status Activity Log</h3>
            <div className="space-y-2.5 border-l-2 border-neutral-200 pl-4">
              {order.timelineEvents.map((ev) => (
                <div key={ev.id} className="text-xs">
                  <p className="font-semibold text-brand-black">{ev.title}</p>
                  {ev.description && <p className="text-neutral-600">{ev.description}</p>}
                  <p className="text-[11px] text-neutral-400 mt-0.5">
                    {new Date(ev.createdAt).toLocaleString('en-IN')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
