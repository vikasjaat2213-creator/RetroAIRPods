# RetroPods Indian Payment Gateway Evaluation: Cashfree Payments vs Razorpay

## Executive Recommendation

**Recommended Primary Gateway: Cashfree Payments** (with **Razorpay** implemented as a modular drop-in adapter via the shared `PaymentGateway` interface in `backend/src/integrations/payments/`).

### Why Cashfree Payments Is Recommended Economically
1. **Lower Base Domestic Transaction Fee:** Cashfree's standard domestic fee is **1.95% + 18% GST** (on the fee), compared to Razorpay's standard **2.00% + 18% GST** (and **2.15% + GST** for corporate credit cards / credit cards on UPI).
2. **Promotional New-Merchant Slab:** Cashfree frequently runs 0% platform fee promotional offers for eligible new merchants up to monthly volume caps (subject to plan terms and UPI mix requirements).
3. **Sole Proprietor / Unregistered Onboarding (Pre-GSTIN):** Both Cashfree and Razorpay support onboarding without a GSTIN as an **Individual / Unregistered Sole Proprietor** using PAN, Aadhaar, and a verified bank account (subject to Indian statutory turnover thresholds for mandatory GST registration).
4. **Minimum Transaction Compatibility:** Both support transactions down to **₹1.00** (Razorpay accepts `100` paise minimum; Cashfree supports ₹1.00+ UPI/PG flows), easily supporting RetroPods' **₹499 fixed COD advance** as well as full online order totals.

---

## Side-by-Side Comparison

| Dimension | Cashfree Payments (Primary) | Razorpay (Modular Secondary) |
| :--- | :--- | :--- |
| **Setup & Annual Maintenance Fee** | ₹0 setup, ₹0 AMC (standard plan) | ₹0 setup, ₹0 AMC (standard plan) |
| **Standard Domestic PG Fee** | **~1.95% + 18% GST** (plus eligible new-merchant 0% promos) | **2.00% + 18% GST** (GST applies on gateway fee only) |
| **UPI Charges** | Standard bank-to-bank UPI carries 0% bank MDR; gateway platform fee 1.95% standard (or 0% on eligible promotional slabs) | 0% bank MDR on standard UPI, **2.00% + GST** Razorpay platform fee; **2.15% + GST** for Credit Card on UPI |
| **Card Charges (Domestic / Corporate / Intl)** | ~1.95% + GST domestic cards; ~2.95%–2.99% international cards | 2.00% + GST domestic cards; 2.15% + GST corporate credit cards; ~3.00% + GST international cards |
| **Minimum Transaction Amount** | **₹1.00** (handles ₹499 COD advance cleanly) | **₹1.00** (`100` paise subunit) |
| **Merchant Eligibility (No GSTIN Yet)** | Eligible as Individual / Unregistered Sole Proprietor with PAN, Aadhaar, Bank Account & store proof | Eligible as Individual / Unregistered Sole Proprietor with PAN, Aadhaar, Bank Account & website/store URL |
| **Settlement Cycle** | **T+1 business day** standard domestic (Instant Settlement optional add-on subject to risk approval); small rolling payout threshold | **T+1 business day** standard domestic (On-Demand Instant Settlement add-on ~0.20%–0.30% extra); ~₹100 rolling threshold |
| **Webhook & Signature Verification** | HMAC-SHA256 Base64 (`timestamp + rawBody` with Client Secret) + Server `GET /pg/orders/{id}` status verification | HMAC-SHA256 Hex (`order_id\|payment_id` for checkout + raw body `X-Razorpay-Signature` for webhook) |

---

## Architectural Modularity

RetroPods routes all payment initialization, signature validation, webhook processing, and refunds through `backend/src/integrations/payments/types.ts` (`PaymentGateway` interface) and `gatewayFactory.ts`:

- `CashfreeGateway` (`backend/src/integrations/payments/cashfree.gateway.ts`)
- `RazorpayGateway` (`backend/src/integrations/payments/razorpay.gateway.ts`)

Switching gateways requires updating **one** environment variable (`PAYMENT_GATEWAY_PROVIDER=cashfree` or `razorpay`) alongside that provider's sandbox/live credentials in `backend/.env`.
