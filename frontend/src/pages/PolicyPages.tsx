import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';

function PolicyShell({
  kicker,
  title,
  children,
}: {
  kicker: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="border-b border-neutral-200 pb-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">{kicker}</p>
        <h1 className="mt-1 text-3xl sm:text-4xl font-bold text-brand-black">{title}</h1>
      </div>
      <div className="space-y-5 text-sm text-neutral-700 leading-relaxed">{children}</div>
    </div>
  );
}

export function ShippingPolicyPage() {
  const { config } = useStore();
  return (
    <PolicyShell kicker="Delivery & Dispatch" title="Shipping Policy">
      <p>
        All RetroPods orders are packed and dispatched from our workshop in{' '}
        <strong>{config?.store.warehouseCity || 'Delhi'}, India</strong>.
      </p>
      <div className="rounded-2xl bg-[#FBFBFD] border border-neutral-200 p-5 space-y-2">
        <h2 className="font-bold text-brand-black">Delivery Coverage &amp; Rates</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong>Flat Shipping Fee:</strong> ₹{config?.store.shippingFeeInr ?? 99} per order in
            INR.
          </li>
          <li>
            <strong>Delhi (PIN 110xxx):</strong> Active checkout enabled.
          </li>
          <li>
            <strong>Haryana (PIN 121xxx–136xxx):</strong> Visible for preview, but interstate
            checkout remains disabled until GST registration &amp; professional tax review are
            completed.
          </li>
          <li>
            <strong>Other Indian States:</strong> Currently unavailable at checkout.
          </li>
        </ul>
      </div>
      <p>
        We currently manage courier dispatch manually and update each shipped order with the courier
        company name, tracking ID, external courier tracking link, and dispatch date. Please
        inspect the external parcel packaging at delivery before signing; open-box delivery is not
        supported.
      </p>
    </PolicyShell>
  );
}

export function CancellationPolicyPage() {
  return (
    <PolicyShell kicker="Pre-Shipment Rules" title="Cancellation Policy">
      <p>
        Customers may request order cancellation directly from their{' '}
        <Link to="/orders" className="text-brand-blue underline">
          Order History
        </Link>{' '}
        or by messaging our WhatsApp support desk with their Order Number.
      </p>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          <strong>Eligibility Window:</strong> Cancellation requests can only be accepted{' '}
          <strong>before the order is shipped</strong> (status Pending, Confirmed, or Processing).
          Once handed to the courier, cancellation is unavailable.
        </li>
        <li>
          <strong>Admin Review &amp; Inventory Restoration:</strong> Upon approval by an
          administrator, stock is restored atomically to our catalog.
        </li>
        <li>
          <strong>Refund Processing:</strong> Verified online payments (including full online
          payments and ₹499 COD advances) are processed for refund via the original payment gateway
          where applicable under Indian consumer protection law. RetroPods does not enforce unfair
          automatic forfeiture clauses contrary to statutory rights.
        </li>
      </ul>
    </PolicyShell>
  );
}

export function NoReturnPolicyPage() {
  return (
    <PolicyShell kicker="Transparency & Condition Disclosure" title="No-Return Policy">
      <p>
        Due to the collectible, sealed, and individual condition-graded nature of classic and
        pre-owned Apple iPods, RetroPods operates a strict <strong>No-Return Policy</strong> for
        change-of-mind purchases.
      </p>
      <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-2">
        <h2 className="font-bold text-brand-black">Pre-Purchase &amp; Delivery Guidelines</h2>
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Every pre-owned listing discloses verified battery health %, cosmetic grade (Like New /
            Excellent / Good / Fair), blemishes/defects, and functional test details before purchase.
          </li>
          <li>
            Customers must inspect the <strong>external shipping packaging</strong> upon delivery
            for tampering or transit damage before accepting the parcel.
          </li>
          <li>Open-box delivery is not provided by courier partners.</li>
        </ul>
      </div>
      <p>
        <strong>Statutory Consumer Rights Preserved:</strong> Nothing in this policy excludes or
        limits your non-waivable rights under the Consumer Protection Act, 2019 (India). If an
        item arrives defective, damaged in transit, materially different from its disclosed
        condition/listing, or incorrect, contact WhatsApp support promptly with unboxing proof for
        resolution, repair, replacement, or refund.
      </p>
    </PolicyShell>
  );
}

export function PrivacyPolicyPage() {
  return (
    <PolicyShell kicker="Data Protection" title="Privacy Policy">
      <p>
        RetroPods respects your privacy and collects only information necessary to authenticate your
        account, fulfill iPod deliveries, send transactional notifications, and verify purchases.
      </p>
      <ul className="list-disc pl-5 space-y-2">
        <li>
          <strong>Payment Security:</strong> We never collect, process, or store your debit/credit
          card numbers, CVV, or UPI PINs. Payments are handled securely by PCI-DSS compliant Indian
          payment gateways (Cashfree Payments / Razorpay).
        </li>
        <li>
          <strong>Authentication:</strong> Passwords are stored exclusively as salted bcrypt hashes.
          Sessions rely on HTTP-only cookies.
        </li>
        <li>
          <strong>Communications:</strong> Order status emails and WhatsApp alerts are strictly
          transactional.
        </li>
      </ul>
    </PolicyShell>
  );
}

export function TermsPage() {
  return (
    <PolicyShell kicker="Legal" title="Terms & Conditions">
      <p>
        By accessing or purchasing from RetroPods, you agree to the following terms governed by the
        laws of India, with exclusive jurisdiction in New Delhi courts.
      </p>
      <ul className="list-disc pl-5 space-y-2">
        <li>All prices are listed and transacted in Indian Rupees (INR / ₹).</li>
        <li>
          Currently, RetroPods is not GST registered; standard commercial order receipts are issued
          without GST charges or fabricated GSTINs.
        </li>
        <li>
          Orders are confirmed only after cryptographic server-side payment verification and atomic
          inventory reservation.
        </li>
        <li>
          RetroPods is an independent curator of new and pre-owned Apple iPods and is not affiliated
          with or endorsed by Apple Inc.
        </li>
      </ul>
    </PolicyShell>
  );
}
