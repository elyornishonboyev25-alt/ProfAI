# ProfAI API

Production-grade Express + TypeScript backend for ProfAI.

## Owner promo codes

The owner dashboard's Promocode tab creates shared codes with either a 10%, 20% or 30% checkout discount, or free Premium for one week, one calendar month, three calendar months or an unlimited period. The existing owner access middleware protects list, create and activation endpoints under `/billing/owner/promo-codes`. Codes are stored in PostgreSQL and become usable immediately after activation; no environment change or restart is needed. Apply migration `20261211150000_owner_promo_codes` before running this version (production startup already runs `prisma migrate deploy`).

Users can enter these codes in the existing Premium promo field; discount codes also work in the checkout field. Premium codes are recorded once per account and append finite access after existing subscriptions. Unlimited uses the same entitlement as owner-granted unlimited Premium. Deactivation blocks future use without removing access already granted. The trash button permanently deletes a code through `DELETE /billing/owner/promo-codes/:code`, including its dependent redemption rows, while keeping already-granted access and immutable Premium history. Recreating a deleted name does not grant a second reward to an account that already used it. Existing Telegram, referral, campaign and environment-configured checkout codes retain their behavior, and conflicting code names cannot be created.

Validation from the repository root: `npm run test:owner-promocodes`. This includes PostgreSQL migration constraints, concurrent redemption and rollback, owner authorization, checkout totals, UI flows and desktop/mobile browser checks.

## Telegram Classes & Premium

`@IvyGoo_bot` first verifies a teacher's Gmail, then asks for a class name and creates its invitation link. Subsequent classes reuse the verified teacher identity. Students join through `?start=cls_<inviteCode>`, confirm their Gmail with an emailed code, and wait for teacher approval. A teacher can add students later or explicitly replace an active seat with an approved unpaid student. Replacement transfers only the remaining class entitlement and keeps both roster records.

Class invoices use the existing monthly group prices (Pro $4.99 / Elite $9.99 per student) and an explicit $9.99 teacher Elite line. No minimum roster size is required for bot classrooms. One teacher spin discounts the entire invoice; student spins never contribute. Active seats are omitted from supplemental invoices. Personal Premium uses the regular $5.99 / $11.99 monthly prices and the same once-per-Telegram-account wheel. Expired/used prizes cannot be reapplied, and a reserved prize cannot fund another checkout.

Bot prices and invoices are displayed in UZS. A new preview fetches the official CBU USD rate (including nominal and effective date), saves it with each base/discounted line price, and applies the percentage before rounding each line to one whole soum using integer arithmetic. The total is exactly the sum of displayed lines. No intermediate rounded USD-cent discount, estimated rate or stale-cache fallback is used. The teacher appears first, followed by a separated student list, savings, total, rate/date and Tashkent quote deadline. Large rosters are split within Telegram message limits.

A preview is `QUOTED` and has no payment URL or reserved discount. Only requesting a payment link moves the exact saved quote to `PENDING`; changed rosters/plans/discounts and expired or superseded quotes require a refreshed invoice. Click receives the saved whole-soum amount exactly. A provider callback cannot fulfill a preview. The shared wheel block and deadlines are unchanged: 50% lasts 10 minutes; all other prizes last 24 hours. Class wheel state, draws and return links carry the owning class context; students cannot open a teacher's class wheel.

Required bot variables: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME=IvyGoo_bot`, `TELEGRAM_SITE_URL=https://ivygoo.com`, `TELEGRAM_WEBHOOK_URL=https://prof-ai-production.up.railway.app/api/v1/telegram/webhook`, and `TELEGRAM_WEBHOOK_SECRET`. Gmail verification also requires the existing `RESEND_API_KEY` / verified `AUTH_EMAIL_FROM`. `WHEEL_TESTERS` is empty by default; explicitly listed testers receive no real discount. Channel membership is not required for the wheel.

Apply Prisma migrations before starting the API. Check `/api/v1/telegram/health` for the configured username, readiness, mode and a sanitized startup error. Startup verifies the token's username, registers the webhook with its secret and retries transient startup errors. Long polling remains available when the webhook URL is empty; run only one polling instance.

Click remains unavailable until `AUTOMATED_BILLING_ENABLED=true`, `CLICK_MERCHANT_ID`, `CLICK_SERVICE_ID` and `CLICK_SECRET_KEY` are configured. Configure both Click prepare and complete callbacks to `POST /api/v1/billing/callbacks/click`. The existing signed Click handler dispatches `bot_` orders, validates the amount and prepare reference, and atomically fulfills all invoice seats once. Opening a return link never grants access. Pending quotes expire within 15 minutes or the prize deadline; a prepared transaction keeps its quoted price. Clicking Pay before Click is connected records a request; the bot sends that payer a current checkout link after activation. Expired prizes are not promised for future payments.

Paid Gmail entitlements work before a website account exists. On registration/sign-in or loading Classes, matching verified site accounts receive the same website workspace and group. These entitlements also drive access checks, Premium badges and the owner's entitlement summary. Account deletion anonymizes email-keyed bot records. No daily vocabulary, streak reminders or marketing broadcast scheduler is started; the only background deliveries are requested checkout links and payment receipts, tracked per recipient.

Validation: `npm run test:telegram`, the billing/auth/learning-center backend suites, and `node scripts/test-listening-parts-ui.mjs scripts/tests/bot-class-wheel-ui.tsx` from the repository root. Set `WHEEL_UI_CONTEXT=personal` for the personal wheel return path. Provider callbacks are tested with fake credentials; a real Click payment cannot be tested before merchant activation.

## Stack
- Node.js + Express
- TypeScript
- PostgreSQL
- Prisma ORM
- JWT access + refresh tokens
- Zod validation
- bcrypt password hashing
- Helmet + rate limiting

## Project Layout

```text
backend/
├── prisma/
│   ├── schema.prisma
│   └── seed.ts
├── src/
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── types/
│   ├── utils/
│   ├── app.ts
│   └── index.ts
└── docs/
    └── API.md
```

## Environment
Create `.env` from `.env.example`.

Required variables:
- `DATABASE_URL`
- `ACCESS_TOKEN_SECRET`
- `REFRESH_TOKEN_SECRET`
- `ACCESS_TOKEN_EXPIRES_IN`
- `REFRESH_TOKEN_EXPIRES_IN`
- `CORS_ORIGIN`
- `PORT`
- `GOOGLE_CLIENT_ID`

## Local Setup

1. Install dependencies:
```bash
cd backend
npm install
```

2. Generate Prisma client:
```bash
npm run prisma:generate
```

3. Run migrations:
```bash
npm run prisma:migrate
```

4. Seed database:
```bash
npm run db:seed
```

5. Start API:
```bash
npm run dev
```

API base URL: `http://localhost:5001/api/v1`

## Production Deployment

### Railway / Render
1. Create PostgreSQL service.
2. Set backend environment variables from `.env.example`.
3. Build command:
```bash
npm install && npm run prisma:generate && npm run build
```
4. Start command:
```bash
npm run start
```
5. After deploy, run migrations:
```bash
npm run prisma:deploy
```

## Notes
- Scoring, XP, level progression, streaks, achievements, weekly activity, and leaderboard all run with real database logic.
- Admin-only test creation is protected by role-based access checks.
