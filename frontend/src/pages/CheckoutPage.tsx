import { AlertCircle, CheckCircle2, Lock, ShieldCheck, Truck } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiRequest } from '../lib/api';
import { formatCondition, formatInr } from '../lib/format';
import type { PaymentMethodType } from '../types/api';

interface PreviewResponse {
  items: Array<{
    variantId: string;
    productId: string;
    productName: string;
    condition: 'NEW' | 'PRE_OWNED';
    storageCapacity: string;
    color: string;
    batteryHealthPct: number | null;
    cosmeticCondition: string | null;
    unitPriceInr: number;
    quantity: number;
    lineTotalInr: number;
    imageUrl: string | null;
  }>;
  pricing: {
    subtotalInr: number;
    onlineDiscountInr: number;
    shippingFeeInr: number;
    totalAmountInr: number;
    codAdvanceInr: number;
    codRemainingInr: number;
    onlinePayableInr: number;
  };
  coverage: {
    eligible: boolean;
    normalizedState: string;
    pinCode: string;
    reasonCode: string;
    message: string;
  } | null;
  policies: {
    noReturnPolicySummary: string;
  };
}

interface InitiateCheckoutResponse {
  reusedIdempotentOrder: boolean;
  orderNumber: string;
  orderId: string;
  payment: {
    provider: 'cashfree' | 'razorpay';
    environment: 'sandbox' | 'live';
    gatewayOrderId: string;
    paymentSessionId?: string;
    publicKeyId?: string;
    amountInr: number;
    amountSubunit: number;
    currency: 'INR';
  };
  guestAccessToken: string | null;
}

declare global {
  interface Window {
    Cashfree?: (opts: { mode: 'sandbox' | 'production' }) => {
      checkout: (opts: { paymentSessionId: string; redirectTarget: string }) => Promise<unknown>;
    };
    Razorpay?: new (opts: Record<string, unknown>) => {
      open: () => void;
    };
  }
}

function loadExternalScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load payment SDK: ${src}`));
    document.body.appendChild(s);
  });
}

export function CheckoutPage() {
  const { config, user, addresses, cartItems, clearCart } = useStore();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isBuyNow = searchParams.get('mode') === 'buy-now';
  const buyNowVariantId = searchParams.get('variantId') || '';
  const buyNowQty = Math.max(1, Number(searchParams.get('qty') || 1));

  const checkoutLines = useMemo(() => {
    if (isBuyNow && buyNowVariantId) {
      return [{ variantId: buyNowVariantId, quantity: buyNowQty }];
    }
    return cartItems.map((c) => ({ variantId: c.variantId, quantity: c.quantity }));
  }, [isBuyNow, buyNowVariantId, buyNowQty, cartItems]);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodType>('FULL_ONLINE');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingLine1, setShippingLine1] = useState('');
  const [shippingLine2, setShippingLine2] = useState('');
  const [shippingLandmark, setShippingLandmark] = useState('');
  const [shippingCity, setShippingCity] = useState('New Delhi');
  const [shippingState, setShippingState] = useState('Delhi');
  const [shippingPinCode, setShippingPinCode] = useState('');
  const [acceptedNoReturnPolicy, setAcceptedNoReturnPolicy] = useState(false);
  const [notes, setNotes] = useState('');

  const [idempotencyKey] = useState(() =>
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : `rp_${Date.now()}_${Math.random().toString(36).slice(2)}`
  );

  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [coverageMsg, setCoverageMsg] = useState<{ eligible: boolean; message: string } | null>(
    null
  );
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Autofill logged-in customer details and default address
  useEffect(() => {
    if (user) {
      setCustomerName((v) => v || user.name || '');
      setCustomerEmail((v) => v || user.email || '');
      setCustomerPhone((v) => v || (user.phone ? user.phone.slice(-10) : ''));
    }
    const defAddr = addresses.find((a) => a.isDefault) || addresses[0];
    if (defAddr) {
      setShippingLine1((v) => v || defAddr.line1);
      setShippingLine2((v) => v || defAddr.line2 || '');
      setShippingLandmark((v) => v || defAddr.landmark || '');
      setShippingCity((v) => v || defAddr.city);
      setShippingState(defAddr.state);
      setShippingPinCode((v) => v || defAddr.pinCode);
    }
  }, [user, addresses]);

  // Fetch server-computed pricing preview
  useEffect(() => {
    let active = true;
    async function loadPreview() {
      if (checkoutLines.length === 0) {
        setPreview(null);
        return;
      }
      setLoadingPreview(true);
      try {
        const res = await apiRequest<PreviewResponse>('/checkout/preview', {
          method: 'POST',
          body: JSON.stringify({
            items: checkoutLines,
            paymentMethod,
            shippingState,
            shippingPinCode: shippingPinCode.length === 6 ? shippingPinCode : undefined,
          }),
        });
        if (!active) return;
        setPreview(res);
        setCoverageMsg(res.coverage ? { eligible: res.coverage.eligible, message: res.coverage.message } : null);
      } catch (err) {
        if (active) setErrorMsg(err instanceof Error ? err.message : 'Unable to compute summary.');
      } finally {
        if (active) setLoadingPreview(false);
      }
    }
    loadPreview();
    return () => {
      active = false;
    };
  }, [checkoutLines, paymentMethod, shippingState, shippingPinCode]);

  const applySavedAddress = (addrId: string) => {
    const found = addresses.find((a) => a.id === addrId);
    if (!found) return;
    setCustomerName(found.fullName);
    setCustomerPhone(found.phone.slice(-10));
    setShippingLine1(found.line1);
    setShippingLine2(found.line2 || '');
    setShippingLandmark(found.landmark || '');
    setShippingCity(found.city);
    setShippingState(found.state);
    setShippingPinCode(found.pinCode);
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);

    try {
      const initRes = await apiRequest<InitiateCheckoutResponse>('/checkout/initiate', {
        method: 'POST',
        body: JSON.stringify({
          idempotencyKey,
          source: isBuyNow ? 'BUY_NOW' : 'CART',
          items: checkoutLines,
          paymentMethod,
          customerName,
          customerEmail,
          customerPhone,
          shippingLine1,
          shippingLine2: shippingLine2 || null,
          shippingLandmark: shippingLandmark || null,
          shippingCity,
          shippingState,
          shippingPinCode,
          acceptedNoReturnPolicy,
          notes: notes || null,
        }),
      });

      const guestQuery = initRes.guestAccessToken
        ? `&token=${encodeURIComponent(initRes.guestAccessToken)}`
        : '';

      // Launch real Payment Gateway SDK (Cashfree or Razorpay)
      if (initRes.payment.provider === 'cashfree') {
        await loadExternalScript('https://sdk.cashfree.com/js/v3/cashfree.js');
        if (!window.Cashfree || !initRes.payment.paymentSessionId) {
          throw new Error('Cashfree checkout session did not initialize.');
        }
        const cf = window.Cashfree({
          mode: initRes.payment.environment === 'live' ? 'production' : 'sandbox',
        });
        await cf.checkout({
          paymentSessionId: initRes.payment.paymentSessionId,
          redirectTarget: '_modal',
        });

        // After modal completes/closes, verify server-side directly with Cashfree API
        const verifyRes = await apiRequest<{
          paid: boolean;
          orderNumber: string;
          message?: string;
        }>('/payments/verify', {
          method: 'POST',
          body: JSON.stringify({ gatewayOrderId: initRes.payment.gatewayOrderId }),
        });

        if (verifyRes.paid && !isBuyNow) {
          await clearCart().catch(() => {});
        }
        navigate(
          `/checkout/status?orderNumber=${encodeURIComponent(initRes.orderNumber)}&order_id=${encodeURIComponent(
            initRes.payment.gatewayOrderId
          )}${guestQuery}`
        );
      } else if (initRes.payment.provider === 'razorpay') {
        await loadExternalScript('https://checkout.razorpay.com/v1/checkout.js');
        if (!window.Razorpay || !initRes.payment.publicKeyId) {
          throw new Error('Razorpay Checkout SDK failed to initialize.');
        }

        await new Promise<void>((resolve, reject) => {
          const rzp = new window.Razorpay!({
            key: initRes.payment.publicKeyId,
            amount: initRes.payment.amountSubunit,
            currency: 'INR',
            name: 'RetroPods',
            description: `Order ${initRes.orderNumber}`,
            order_id: initRes.payment.gatewayOrderId,
            prefill: {
              name: customerName,
              email: customerEmail,
              contact: customerPhone,
            },
            handler: async (response: {
              razorpay_order_id: string;
              razorpay_payment_id: string;
              razorpay_signature: string;
            }) => {
              try {
                const verifyRes = await apiRequest<{ paid: boolean }>('/payments/verify', {
                  method: 'POST',
                  body: JSON.stringify({
                    gatewayOrderId: response.razorpay_order_id,
                    gatewayPaymentId: response.razorpay_payment_id,
                    signature: response.razorpay_signature,
                  }),
                });
                if (verifyRes.paid && !isBuyNow) {
                  await clearCart().catch(() => {});
                }
                navigate(
                  `/checkout/status?orderNumber=${encodeURIComponent(
                    initRes.orderNumber
                  )}&order_id=${encodeURIComponent(initRes.payment.gatewayOrderId)}${guestQuery}`
                );
                resolve();
              } catch (err) {
                reject(err);
              }
            },
            modal: {
              ondismiss: () => {
                reject(new Error('Payment modal dismissed before completion. Inventory was not deducted.'));
              },
            },
            theme: { color: '#0071E3' },
          });
          rzp.open();
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (checkoutLines.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold">No Items in Checkout</h1>
        <p className="text-sm text-neutral-600">Select an iPod from the storefront first.</p>
        <Link to="/shop" className="inline-block px-6 py-3 rounded-full bg-brand-black text-white text-xs font-semibold">
          Go to Shop
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-neutral-200 pb-6 mb-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-brand-blue">
            {user ? `Signed in as ${user.name}` : 'Guest Checkout Enabled'}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-brand-black">Secure Checkout</h1>
        </div>
        {!user && (
          <Link to="/login" className="text-xs font-semibold text-brand-blue hover:underline">
            Have an account? Sign in for saved addresses &amp; order history →
          </Link>
        )}
      </div>

      {!config?.integrations.paymentConfigured && (
        <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <strong>Payment Gateway Credentials Missing:</strong> Active provider (
            <code className="font-mono uppercase">{config?.integrations.paymentProvider}</code>,{' '}
            {config?.integrations.paymentEnv} mode) does not have sandbox/live API keys set in{' '}
            <code className="font-mono">backend/.env</code>. Checkout cannot create a payment order
            until real sandbox credentials are configured (RetroPods never uses fake payment bypasses).
          </div>
        </div>
      )}

      <form onSubmit={handleCheckoutSubmit} className="grid lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {/* Saved Address Quick Picker */}
          {addresses.length > 0 && (
            <div className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-5 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-neutral-600">
                Use a Saved Address
              </p>
              <div className="grid sm:grid-cols-2 gap-2.5">
                {addresses.map((addr) => (
                  <button
                    key={addr.id}
                    type="button"
                    onClick={() => applySavedAddress(addr.id)}
                    className="text-left p-3 rounded-xl border border-neutral-200 bg-white hover:border-brand-blue text-xs space-y-0.5 transition-colors"
                  >
                    <div className="font-semibold text-brand-black">{addr.fullName}</div>
                    <div className="text-neutral-600 truncate">{addr.line1}</div>
                    <div className="text-neutral-500">
                      {addr.city}, {addr.state} — {addr.pinCode}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Customer Contact Details */}
          <div className="rounded-2xl border border-neutral-200 p-6 space-y-4 bg-white">
            <h2 className="text-lg font-bold text-brand-black">1. Customer Details</h2>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">Full Name *</label>
                <input
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Mobile Number (India 10-digit) *
                </label>
                <input
                  required
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="98XXXXXXXX"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Email Address (for order receipt &amp; tracking) *
                </label>
                <input
                  required
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
            </div>
          </div>

          {/* Delivery Address & State/PIN Validation */}
          <div className="rounded-2xl border border-neutral-200 p-6 space-y-4 bg-white">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-brand-black">2. Delivery Address</h2>
              <span className="inline-flex items-center gap-1 text-xs text-neutral-500">
                <Truck className="w-3.5 h-3.5" /> Warehouse: Delhi
              </span>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Address Line 1 (House / Flat / Street) *
                </label>
                <input
                  required
                  value={shippingLine1}
                  onChange={(e) => setShippingLine1(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Address Line 2 (Optional)
                </label>
                <input
                  value={shippingLine2}
                  onChange={(e) => setShippingLine2(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">
                  Landmark (Optional)
                </label>
                <input
                  value={shippingLandmark}
                  onChange={(e) => setShippingLandmark(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">State *</label>
                <select
                  value={shippingState}
                  onChange={(e) => setShippingState(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 bg-white"
                >
                  <option value="Delhi">Delhi (Checkout Enabled)</option>
                  {config?.delivery.haryanaVisible && (
                    <option value="Haryana">
                      Haryana{' '}
                      {config.delivery.haryanaCheckoutEnabled
                        ? '(Checkout Enabled)'
                        : '(Visible — Checkout Disabled Pending GST)'}
                    </option>
                  )}
                  <option value="Maharashtra">Other States (Blocked)</option>
                  <option value="Uttar Pradesh">Uttar Pradesh (Blocked)</option>
                  <option value="Karnataka">Karnataka (Blocked)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-medium text-neutral-700 block mb-1">PIN Code *</label>
                <input
                  required
                  maxLength={6}
                  pattern="[1-9][0-9]{5}"
                  value={shippingPinCode}
                  onChange={(e) => setShippingPinCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="110001"
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300 font-mono"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-medium text-neutral-700 block mb-1">City *</label>
                <input
                  required
                  value={shippingCity}
                  onChange={(e) => setShippingCity(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-neutral-300"
                />
              </div>
            </div>

            {coverageMsg && (
              <div
                className={`rounded-xl px-4 py-3 text-xs font-medium flex items-start gap-2 ${
                  coverageMsg.eligible
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border border-red-200 text-red-700'
                }`}
              >
                {coverageMsg.eligible ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{coverageMsg.message}</span>
              </div>
            )}
          </div>

          {/* Payment Method Selection */}
          <div className="rounded-2xl border border-neutral-200 p-6 space-y-4 bg-white">
            <h2 className="text-lg font-bold text-brand-black">3. Payment Method</h2>

            <div className="grid sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setPaymentMethod('FULL_ONLINE')}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  paymentMethod === 'FULL_ONLINE'
                    ? 'border-brand-blue bg-blue-50/50 ring-1 ring-brand-blue'
                    : 'border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-brand-black">Full Online Payment</span>
                  <span className="px-2 py-0.5 rounded-full bg-brand-blue text-white text-[10px] font-bold">
                    SAVE ₹{config?.store.fullPaymentDiscountInr ?? 200}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-600">
                  Flat ₹{config?.store.fullPaymentDiscountInr ?? 200} discount on product price via
                  UPI, Cards, or NetBanking.
                </p>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod('COD')}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  paymentMethod === 'COD'
                    ? 'border-brand-blue bg-blue-50/50 ring-1 ring-brand-blue'
                    : 'border-neutral-200 hover:border-neutral-300'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-sm text-brand-black">Cash on Delivery</span>
                  <span className="px-2 py-0.5 rounded-full bg-brand-orange-soft text-brand-orange text-[10px] font-bold">
                    ₹{config?.store.codAdvanceInr ?? 499} ADVANCE
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-neutral-600">
                  Pay fixed ₹{config?.store.codAdvanceInr ?? 499} online now; settle remaining balance
                  upon delivery.
                </p>
              </button>
            </div>

            <div>
              <label className="text-xs font-medium text-neutral-700 block mb-1">
                Delivery Notes (Optional)
              </label>
              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any gate instructions or timing notes..."
                className="w-full px-3.5 py-2 text-sm rounded-xl border border-neutral-300"
              />
            </div>
          </div>
        </div>

        {/* Order Summary & Policy Acceptance */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-neutral-200 bg-[#FBFBFD] p-6 space-y-5 sticky top-24">
            <h2 className="text-lg font-bold text-brand-black">Order &amp; Payment Breakdown</h2>

            {loadingPreview || !preview ? (
              <div className="h-32 rounded-xl bg-neutral-200/70 animate-pulse" />
            ) : (
              <>
                <div className="space-y-3 border-b border-neutral-200 pb-4 max-h-60 overflow-y-auto">
                  {preview.items.map((item) => (
                    <div key={item.variantId} className="flex items-start justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-brand-black">
                          {item.productName} × {item.quantity}
                        </p>
                        <p className="text-neutral-600">
                          {item.storageCapacity} • {item.color} • {formatCondition(item.condition)}
                          {item.batteryHealthPct ? ` (${item.batteryHealthPct}% Battery)` : ''}
                        </p>
                      </div>
                      <span className="font-semibold tabular-nums">
                        {formatInr(item.lineTotalInr)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 text-sm border-b border-neutral-200 pb-4">
                  <div className="flex justify-between">
                    <span className="text-neutral-600">Product Subtotal</span>
                    <span className="font-medium tabular-nums">
                      {formatInr(preview.pricing.subtotalInr)}
                    </span>
                  </div>

                  {preview.pricing.onlineDiscountInr > 0 && (
                    <div className="flex justify-between text-emerald-700">
                      <span>Full Online Discount (Product only)</span>
                      <span className="font-semibold tabular-nums">
                        −{formatInr(preview.pricing.onlineDiscountInr)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-between">
                    <span className="text-neutral-600">Shipping Charge (Delhi)</span>
                    <span className="font-medium tabular-nums">
                      {formatInr(preview.pricing.shippingFeeInr)}
                    </span>
                  </div>

                  <div className="flex justify-between font-semibold pt-1 border-t border-neutral-200">
                    <span>Total Order Value</span>
                    <span className="tabular-nums">{formatInr(preview.pricing.totalAmountInr)}</span>
                  </div>

                  {paymentMethod === 'COD' && (
                    <>
                      <div className="flex justify-between text-brand-blue font-semibold">
                        <span>COD Advance (Payable Online Now)</span>
                        <span className="tabular-nums">
                          {formatInr(preview.pricing.codAdvanceInr)}
                        </span>
                      </div>
                      <div className="flex justify-between text-brand-orange font-semibold">
                        <span>Remaining COD Payable at Delivery</span>
                        <span className="tabular-nums">
                          {formatInr(preview.pricing.codRemainingInr)}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-brand-black">Final Payable Online</span>
                  <span className="text-2xl font-extrabold text-brand-blue tabular-nums">
                    {formatInr(preview.pricing.onlinePayableInr)}
                  </span>
                </div>

                <div className="rounded-xl bg-white border border-neutral-200 p-3.5 text-xs text-neutral-700 space-y-2">
                  <p className="font-semibold text-brand-black">Pre-Purchase Disclosure</p>
                  <p className="leading-relaxed">
                    {preview.policies.noReturnPolicySummary} Inspect external packaging upon arrival;
                    open-box delivery is not offered.
                  </p>
                  <label className="flex items-start gap-2 pt-1 cursor-pointer text-brand-black font-medium">
                    <input
                      type="checkbox"
                      checked={acceptedNoReturnPolicy}
                      onChange={(e) => setAcceptedNoReturnPolicy(e.target.checked)}
                      className="mt-0.5 rounded border-neutral-300 text-brand-blue"
                    />
                    <span>
                      I have read the{' '}
                      <Link to="/no-return-policy" target="_blank" className="text-brand-blue underline">
                        No-Return Policy
                      </Link>
                      ,{' '}
                      <Link to="/cancellation-policy" target="_blank" className="text-brand-blue underline">
                        Cancellation Policy
                      </Link>
                      , and product condition disclosure.
                    </span>
                  </label>
                </div>

                {errorMsg && (
                  <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs font-medium text-red-700">
                    {errorMsg}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (coverageMsg !== null && !coverageMsg.eligible) ||
                    !acceptedNoReturnPolicy
                  }
                  className="w-full inline-flex items-center justify-center gap-2 py-4 rounded-full bg-brand-blue hover:bg-brand-blue-dark disabled:bg-neutral-300 disabled:cursor-not-allowed text-white text-sm font-bold shadow-sm transition-colors"
                >
                  <Lock className="w-4 h-4" />
                  {submitting
                    ? 'Initiating Secure Payment...'
                    : `Pay ${formatInr(preview.pricing.onlinePayableInr)} Securely`}
                </button>

                <p className="text-[11px] text-neutral-500 text-center flex items-center justify-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Server-verified HMAC payment signatures • Card details are never stored
                </p>
              </>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
