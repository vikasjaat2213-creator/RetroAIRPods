const FAQS = [
  {
    q: 'How does Cash on Delivery (COD) work?',
    a: 'COD orders require a fixed ₹499 advance online at checkout regardless of the product price. The remaining order balance (Subtotal + ₹99 shipping − ₹499) is paid upon delivery.',
  },
  {
    q: 'How does the ₹200 Full Online Payment discount work?',
    a: 'When you pay the complete order online (UPI, Card, NetBanking), ₹200 is automatically deducted from the product subtotal (never from the ₹99 shipping charge).',
  },
  {
    q: 'Where does RetroPods currently deliver?',
    a: 'We dispatch from Delhi. Checkout is currently enabled for Delhi PIN codes (110xxx). Haryana is visible for preview, but interstate checkout remains disabled until GST registration and tax compliance review are completed.',
  },
  {
    q: 'What is included in Pre-Owned product listings?',
    a: 'Every pre-owned iPod variant strictly discloses battery health percentage, cosmetic grade (Like New, Excellent, Good, Fair), visible defects or wear, and verified functional testing status.',
  },
  {
    q: 'Do you offer open-box delivery or returns?',
    a: 'RetroPods operates a No-Return Policy and does not offer open-box delivery. Please inspect external packaging before accepting delivery. Statutory consumer rights remain fully intact for defective, transit-damaged, incorrect, or misrepresented units.',
  },
  {
    q: 'Can I cancel my order?',
    a: 'Cancellation requests can be submitted from your Account or via WhatsApp support only before shipping. Once approved before dispatch, inventory is restored and refunds are processed per applicable law.',
  },
];

export function FaqPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="border-b border-neutral-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">Help Center</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-bold text-brand-black">
          Frequently Asked Questions
        </h1>
      </div>
      <div className="space-y-4">
        {FAQS.map((item) => (
          <div key={item.q} className="rounded-2xl border border-neutral-200 bg-white p-6 space-y-2">
            <h2 className="font-bold text-base text-brand-black">{item.q}</h2>
            <p className="text-sm text-neutral-600 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
