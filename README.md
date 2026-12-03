# RetroPods — Premium Apple iPod E-Commerce Platform

**RetroPods** is a full-stack, production-structured e-commerce platform specializing in curated **brand-new** and **diagnostic-verified pre-owned Apple iPods** (`iPod Classic`, `iPod Nano`, `iPod Shuffle`, and `iPod Touch`), tailored for the Indian market (`INR`).

The platform starts with an **empty product catalog** (zero demo products or fake inventory) and seeds only the initial categories, store configuration, and **one predefined administrator account**.

---

## 1. Architecture Overview

The repository separates **Frontend**, **Backend**, **Database**, and **External Integrations**:

```text
IPOD/
├── frontend/                   # React 18 + TypeScript + Vite + Tailwind CSS storefront & admin UI
│   └── src/
│       ├── components/         # Original RetroPods SVG logo, interactive Click-Wheel hero, Navbar, Footer, Cards
│       ├── context/            # Global auth, cart (DB + guest sync), wishlist, recently viewed
│       ├── lib/                # Typed fetch wrapper, INR & status formatters
│       └── pages/              # 18+ Storefront, Account, Checkout, Order Tracking, Receipt & Admin pages
├── backend/                    # Node.js + Express + TypeScript REST API
│   ├── prisma/
│   │   ├── schema.prisma       # Relational DB schema (SQLite local default, PostgreSQL ready)
│   │   └── seed.ts             # Seeds categories, StoreSettings & single predefined ADMIN account ONLY
│   ├── src/
│   │   ├── config/             # Zod env validation & secret-redacting logger
│   │   ├── db/                 # Prisma client singleton
│   │   ├── middleware/         # Dual JWT/cookie auth (customer vs admin), CSRF origin protection, rate limiters
│   │   ├── integrations/       # Modular external service adapters:
│   │   │   ├── payments/       # CashfreeGateway (primary) & RazorpayGateway (secondary) behind PaymentGateway
│   │   │   ├── storage/        # CloudinaryStorageProvider (magic-byte verified memory uploads)
│   │   │   ├── notifications/  # Nodemailer SMTP Email + Meta WhatsApp Cloud API + NotificationLog
│   │   │   ├── shipping/       # ManualShippingProvider + ShiprocketProvider interface
│   │   │   └── auth/           # Google OAuth2 ID token verifier
│   │   └── modules/            # Store, Auth, Admin Auth, Products, Wishlist, Cart, Reviews, Checkout, Payments, Orders, Admin
│   └── tests/                  # Vitest + Supertest E2E test suite
├── docs/
│   └── payment-gateway-evaluation.md
├── scripts/
│   └── dev.mjs                 # Cross-platform local dev runner (backend + frontend)
└── .env.example                # Complete environment configuration template
```

---

## 2. Payment Gateway Evaluation & Recommendation

Full comparison available in [docs/payment-gateway-evaluation.md](docs/payment-gateway-evaluation.md).

- **Recommended Primary Gateway:** **Cashfree Payments** (~1.95% + 18% GST base domestic rate, promotional 0% slabs for eligible new merchants, T+1 settlement, ₹1.00 minimum transaction, individual/sole-proprietor onboarding without GSTIN).
- **Modular Alternative Implemented:** **Razorpay** (2.00% + 18% GST base domestic rate, T+1 settlement, ₹1.00 minimum, sole-proprietor onboarding without GSTIN).
- Switch active providers anytime by setting `PAYMENT_GATEWAY_PROVIDER=cashfree` or `razorpay` in `backend/.env`.

### Payment Math Rules Enforced Server-Side
- **Cash on Delivery (`COD`):** Fixed **₹499** online advance + remaining `(Subtotal + ₹99 Shipping - ₹499)` collected at delivery.
- **Full Online Payment (`FULL_ONLINE`):** Flat **₹200** discount applied strictly to the **product price** (never shipping): `(Subtotal - ₹200 + ₹99 Shipping)`.
- **Inventory Safety:** Stock is reduced **only** after server-side signature/gateway verification inside an atomic database transaction. Failed or incomplete payments never reduce inventory.

---

## 3. Prerequisites

- **Node.js** `v20+` or `v22+` (`v22.20.0` verified)
- **npm** `v10+`
  - *Windows PowerShell note:* If PowerShell Execution Policy blocks `npm`, run `npm.cmd` instead (or use Command Prompt).

---

## 4. Installation Instructions

From the project root (`IPOD/`):

```bash
# 1. Install backend and frontend dependencies
npm.cmd run install:all

# 2. Create backend environment config from template
cp .env.example backend/.env
```

Edit `backend/.env` and review:
- `ADMIN_EMAIL` & `ADMIN_INITIAL_PASSWORD` (predefined single admin login)
- `JWT_CUSTOMER_SECRET`, `JWT_ADMIN_SECRET`, `OTP_HMAC_SECRET`
- `WHATSAPP_SUPPORT_NUMBER` (digits with country code, e.g. `9198XXXXXXXX`)

---

## 5. Database Setup, Migrations & Seeding

Local development uses **SQLite** (`file:./dev.db`) out of the box so no external database server is needed.

```bash
# 1. Generate Prisma Client
npm.cmd run db:generate

# 2. Apply database migrations
npm.cmd --prefix backend run db:migrate:dev -- --name init

# 3. Seed ONLY categories, default store settings, and the single admin account (ZERO demo products)
npm.cmd run db:seed
```

To inspect the database visually:
```bash
npm.cmd --prefix backend exec -- prisma studio
```

---

## 6. Local Startup Commands

Run both Backend (`http://localhost:4000`) and Frontend (`http://localhost:5173`) concurrently:

```bash
npm.cmd run dev
```

Or run them in two separate terminals:
```bash
# Terminal 1 — Backend API
npm.cmd run dev:backend

# Terminal 2 — Frontend Storefront & Admin UI
npm.cmd run dev:frontend
```

### Local URLs
- **Customer Storefront:** `http://localhost:5173`
- **Admin Login Portal:** `http://localhost:5173/admin/login`
- **Admin Dashboard:** `http://localhost:5173/admin`
- **API Health Check:** `http://localhost:4000/api/health`

---

## 7. Admin Account Setup & Security

- **Exactly ONE admin account** is created during `db:seed` using `ADMIN_EMAIL` and `ADMIN_INITIAL_PASSWORD` from `backend/.env`.
- Public admin registration does **not** exist.
- Admin login uses strict IP rate-limiting, 5-attempt temporary lockout, bcryptjs password hashing, and an HTTP-only `rp_admin_session` cookie signed with `JWT_ADMIN_SECRET`.
- **Change Default Password Immediately:** Sign in at `/admin/login`, navigate to **Notifications & Security**, and change your password. Updating the password increments `tokenVersion` in the database and invalidates all previous admin sessions.

---

## 8. Payment Gateway Sandbox Setup

RetroPods **never** simulates fake payment successes when credentials are missing.

### Option A: Cashfree Sandbox (Recommended)
1. Create a Cashfree Merchant account and switch to **Sandbox** in the Cashfree PG Dashboard.
2. Generate API Keys (`Client ID` and `Client Secret`).
3. Set in `backend/.env`:
   ```env
   PAYMENT_GATEWAY_PROVIDER=cashfree
   PAYMENT_ENV=sandbox
   CASHFREE_APP_ID=your_sandbox_client_id
   CASHFREE_SECRET_KEY=your_sandbox_client_secret
   CASHFREE_API_VERSION=2023-08-01
   ```
4. For webhooks locally, expose `http://localhost:4000` via ngrok/Cloudflare Tunnel and set your Cashfree Webhook URL to `https://<your-tunnel>/api/payments/webhook/cashfree`.

### Option B: Razorpay Test Mode
1. Create a Razorpay account and enable **Test Mode**.
2. Generate Test API Key ID (`rzp_test_...`) & Key Secret, plus configure a Webhook Secret.
3. Set in `backend/.env`:
   ```env
   PAYMENT_GATEWAY_PROVIDER=razorpay
   PAYMENT_ENV=sandbox
   RAZORPAY_KEY_ID=rzp_test_xxxxxxxx
   RAZORPAY_KEY_SECRET=xxxxxxxx
   RAZORPAY_WEBHOOK_SECRET=xxxxxxxx
   ```
4. Set Razorpay Webhook URL to `https://<your-tunnel>/api/payments/webhook/razorpay` for events `payment.captured`, `order.paid`, `payment.failed`, `refund.processed`.

---

## 9. Optional External Services Configuration

All external services degrade **honestly** (recording `NOT_CONFIGURED` or showing clear setup notices instead of faking success):

- **Cloudinary (Image Upload):** Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`. Without Cloudinary credentials, admins can still attach permanent HTTPS image URLs.
- **Email Notifications (SMTP):** Set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `EMAIL_FROM`.
- **WhatsApp Business Cloud API:** Set `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`. Support chat links always work using `WHATSAPP_SUPPORT_NUMBER`.
- **Mobile OTP Login:** Uses WhatsApp Cloud API when configured. Strictly for local laptop testing without Meta Cloud approval, you may opt in via `ALLOW_LOCAL_DEV_OTP_CONSOLE=true` in `backend/.env` to print OTPs only to the local backend terminal.
- **Google Sign-In:** Set `GOOGLE_CLIENT_ID` (from Google Cloud Console OAuth 2.0 Web Client, adding `http://localhost:5173` as an Authorized JavaScript Origin).

---

## 10. Delivery Coverage & GST Configuration

- **Initial Warehouse:** Delhi.
- **Active Delivery:** Delhi PIN codes (`110001`–`110099`), flat **₹99** shipping.
- **Haryana:** Visible in storefront/checkout selector, **checkout disabled** until the store owner enters a valid 15-character **GSTIN**, legal business name, checks **GSTIN Configured**, confirms **Tax Professional Reviewed Interstate Rules**, and enables Haryana checkout in `/admin` -> **Store & GST Settings**.
- **Receipts:** Prior to GST configuration, customer receipts are titled **ORDER RECEIPT** with no GSTIN and no GST tax breakup.

---

## 11. Running Automated & Manual Tests

Run the full backend integration & security suite (Vitest + Supertest):

```bash
npm.cmd test
```

Verify both production builds compile cleanly:
```bash
npm.cmd run build
```

The automated test suite verifies:
- Empty initial product database & single-admin seed enforcement
- Admin RBAC isolation, bad login rejection, no public admin registration, and password-change token rotation
- Mandatory pre-owned variant fields (`batteryHealthPct`, `cosmeticCondition`, `defectsOrIssues`, `functionalCondition`)
- Product CRUD, image magic-byte validation, URL image attachment, reordering, primary toggling, deletion
- Customer registration, cart stock clamping, wishlist, delivery restrictions (Delhi vs Haryana GST block vs Other States vs PIN mismatch)
- Exact ₹499 COD advance & ₹200 Full Online product-only discount math
- Cashfree & Razorpay cryptographic HMAC signature & webhook verification, idempotency, stock deduction only on verified payment, oversell race protection + automatic refund, pre-shipment cancellation stock restoration, post-shipment cancellation block, courier tracking, non-GST receipts, and verified-purchase-only reviews.

---

## 12. Future Production Deployment Guide

1. **Switch Database to PostgreSQL:**
   - Update `provider = "postgresql"` in `backend/prisma/schema.prisma`.
   - Provision managed PostgreSQL (Neon, Supabase, RDS, or Railway) and set `DATABASE_URL`.
   - Generate and apply production migrations (`npx prisma migrate deploy`) and run `npm run db:seed`.
2. **Harden Production Environment Variables:**
   - Set `NODE_ENV=production`, `COOKIE_SECURE=true`, strong 64-char random secrets for `JWT_CUSTOMER_SECRET`, `JWT_ADMIN_SECRET`, `OTP_HMAC_SECRET`, and a strong `ADMIN_INITIAL_PASSWORD`.
   - Set `ALLOW_LOCAL_DEV_OTP_CONSOLE=false`.
   - Set `PAYMENT_ENV=live` with live Cashfree/Razorpay credentials and verified production webhook URLs.
   - Configure Cloudinary, SMTP, Meta WhatsApp Cloud API, and Google OAuth production origins (`https://your-domain.in`).
3. **Build & Run:**
   ```bash
   npm run build
   NODE_ENV=production npm --prefix backend start
   ```
   When built (`frontend/dist` present) with `NODE_ENV=production`, the Express server serves the compiled frontend SPA directly behind HTTPS/TLS (Nginx, Caddy, Render, Railway, or Fly.io), or you may deploy `frontend/dist` to Vercel/Cloudflare Pages with `VITE_API_BASE_URL` pointing to your API origin and `CORS_ORIGIN` updated accordingly.
4. **Shiprocket Integration:**
   - Extend `ShiprocketProvider` in `backend/src/integrations/shipping/shipping.provider.ts` using `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` when ready to automate courier AWB generation.
