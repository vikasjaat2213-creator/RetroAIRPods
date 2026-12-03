import { MapPin, MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppLink } from '../lib/format';

export function ContactPage() {
  const { config } = useStore();
  const [topic, setTopic] = useState('Pre-Purchase Question');
  const [orderRef, setOrderRef] = useState('');
  const [message, setMessage] = useState('');

  const waNum = config?.store.whatsappNumber || '919999999999';
  const composedText = [
    `Hi RetroPods Support (${topic}),`,
    orderRef.trim() ? `Order Reference: ${orderRef.trim()}` : '',
    message.trim() || 'I would like assistance with my query.',
  ]
    .filter(Boolean)
    .join('\n');

  const waUrl = buildWhatsAppLink(waNum, composedText);

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-10">
      <div className="space-y-2 border-b border-neutral-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-600">
          WhatsApp-Only Customer Support
        </p>
        <h1 className="text-3xl sm:text-4xl font-bold text-brand-black">Contact RetroPods</h1>
        <p className="text-sm text-neutral-600">
          For fast, direct human assistance on iPod condition reports, Delhi delivery slots, or
          pre-shipment order requests, connect with us exclusively via WhatsApp.
        </p>
      </div>

      <div className="grid md:grid-cols-12 gap-8">
        <div className="md:col-span-7 rounded-2xl border border-neutral-200 p-6 bg-white space-y-4">
          <h2 className="text-lg font-bold">Start a Pre-Filled WhatsApp Inquiry</h2>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">Topic</label>
            <select
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white"
            >
              <option>Pre-Purchase Question</option>
              <option>Pre-Owned Condition &amp; Battery Inquiry</option>
              <option>Order Status / Tracking Help</option>
              <option>Pre-Shipment Cancellation Request</option>
              <option>Defective / Transit Damage Report</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">
              Order Number (Optional)
            </label>
            <input
              value={orderRef}
              onChange={(e) => setOrderRef(e.target.value)}
              placeholder="e.g. RP-20261202-..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 font-mono"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-neutral-700 block mb-1">Your Message</label>
            <textarea
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Tell us which iPod generation or order you need help with..."
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
            />
          </div>

          <a
            href={waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            Open WhatsApp Support Chat
          </a>
        </div>

        <div className="md:col-span-5 space-y-4">
          <div className="rounded-2xl metallic-surface p-6 space-y-3 text-sm">
            <div className="flex items-center gap-2 font-bold text-brand-black">
              <MapPin className="w-4 h-4 text-brand-blue" /> Workshop &amp; Dispatch Origin
            </div>
            <p className="text-xs text-neutral-700">
              {config?.store.warehouseAddress || 'New Delhi, India'}
            </p>
            <p className="text-xs text-neutral-600">
              Support Channel: WhatsApp Only (+{waNum})
            </p>
            <p className="text-xs text-neutral-600">
              Order Notifications Email: {config?.store.supportEmail || 'support@retropods.in'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
