# Partner promo codes

Owners add a Gmail in **Owner dashboard → Partners**. An account need not exist yet. The server creates a unique `PARTNER…` code. Signing in with the invited Gmail reveals **Account → Partner dashboard**, a dedicated page at `/partner`. Partners see only their referrals and invoice history; customer email addresses are not returned.

The code can be entered at checkout, in the promo box, or shared as `/premium?promo=CODE`. Applying it records when the customer applied the code, including customers who have not bought anything. Registration dates and application dates are shown separately in Tashkent time. A customer can have one partner; reapplying the same code is harmless. Self-referrals and switching partners are rejected. Pausing a code blocks new claims and checkout but preserves existing reports.

The buyer receives 20% off the selected plan's full invoice. Partner discounts do not stack with wheel discounts. Existing non-partner promotions retain their previous behavior. A signed, account-bound quote must still match at checkout.

Only confirmed payments accrue commission, within the same transaction that activates the subscription. The commission is 20% of the actual paid amount, rounded down to the smallest currency unit. For example, an invoice of 100,000 UZS becomes 80,000 UZS and earns 16,000 UZS. Callback retries cannot credit it twice. Pending, failed and canceled invoices earn nothing. UZS and USD balances remain separate.

The commission ledger is independent of the customer's personal account. Deleting a customer's account removes their identity and referral but preserves the confirmed commission and an anonymized purchase record. Deleting a partner's account removes their partner invitation, referrals and ledger; owners can pause a code without deleting that history.

## Card payout setup still required

The owner has not connected a business payout service. This release records earned commission as `WAITING_SETUP`, shows that state to both parties, and never reports a transfer as paid. `payoutReady` is false. It does not collect card numbers or pretend that merchant payment acceptance credentials can transfer money to a recipient.

To activate automatic card transfers, first connect a bank or payout provider with outgoing transfer support and obtain its merchant-specific API documentation and credentials. [ATMOS Payout](https://atmos.uz/en/solutions/taxi-fleets) is one service advertising automated card payout APIs; it is not configured in this release.

The provider integration must add hosted/tokenized recipient enrollment, currency support or an explicit exchange policy for USD commissions, idempotent outgoing transfer creation keyed by commission ledger ID, durable retries and status reconciliation. Only a provider-confirmed successful transfer may populate the ledger's `paidAt` and `payoutReference`. Provider charges must not silently reduce the promised 20% share. Do not reuse a charge/refund API as a payout API.

## Deployment and verification

The normal backend startup runs `prisma migrate deploy`; migration `20261216090000_affiliate_partners` adds partner, referral and commission tables plus order attribution. Deploy the migration before serving the updated API. No existing test content or invoices are rewritten.

Run `npm run test:affiliates` for the backend build, API/commission tests, component tests and desktop/mobile browser checks. The existing backend billing and frontend billing UI suites also include the partner regressions.
