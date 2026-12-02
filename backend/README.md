# ProfAI API

Production-grade Express + TypeScript backend for ProfAI.

## Telegram Classes & Premium

`@IvyGoo_bot` manages named classes, Gmail review, a teacher's overall discount wheel and a single teacher-paid invoice. Students join through `?start=cls_<inviteCode>`, confirm their Gmail with an emailed code, and wait for teacher approval. The teacher's Gmail is verified too. A teacher can add students later or explicitly replace an active seat with an approved unpaid student. Replacement transfers only the remaining class entitlement and keeps both roster records.

Class invoices use the existing monthly group prices (Pro $4.99 / Elite $9.99 per student) and an explicit $9.99 teacher Elite line. No minimum roster size is required for bot classrooms. One teacher spin discounts the entire invoice; student spins never contribute. Active seats are omitted from supplemental invoices. Personal Premium uses the regular $5.99 / $11.99 monthly prices and the same once-per-Telegram-account wheel. Expired/used prizes cannot be reapplied, and a reserved prize cannot fund another checkout.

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
