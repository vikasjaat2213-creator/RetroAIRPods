import { MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { buildWhatsAppLink } from '../lib/format';

export function WhatsAppButton() {
  const { config } = useStore();
  const waNum = config?.store.whatsappNumber || '919999999999';
  const href = buildWhatsAppLink(
    waNum,
    'Hi RetroPods! I would like assistance regarding an iPod or my order.'
  );

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Chat with RetroPods on WhatsApp"
      className="fixed bottom-5 right-5 z-50 no-print inline-flex items-center gap-2.5 px-4 py-3 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white shadow-elevated transition-all hover:scale-[1.03] active:scale-[0.99]"
    >
      <MessageCircle className="w-5 h-5" />
      <span className="text-sm font-semibold hidden sm:inline">WhatsApp Support</span>
    </a>
  );
}
