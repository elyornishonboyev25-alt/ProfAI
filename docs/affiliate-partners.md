# Public partner program

The landing page links to `/partners`, with an interactive calculation, program rules and explicit enrollment consent. Joining is free and does not require an invitation or a subscription. Visitors verify Gmail through the existing signup flow, return to the program and accept rules version `2026-12-17`. The server records `joinedAt` and `termsVersion`; the learning account is retained.

The calculator on both the landing and program pages uses a $6 monthly Premium example and 0–1,000 buyers. A number input and keyboard-accessible slider stay synchronized. It applies the 20% buyer discount, then calculates commission and inviter bonus per purchase in cents before multiplying by the number of buyers. Actual checkout prices remain catalog-driven.

Owners can still add a Gmail before an account exists in Owner dashboard > Partners. That Gmail opens Account > Partner dashboard at `/partner`. Owner invitations retain their attribution and financial history. `/about` explains actual AI providers, submitted data, payments and support; `/privacy` and `/terms` provide focused views of the same maintained information.

## Three sharing actions

Automatically issued partner codes contain six uppercase letters/digits, for example `K7M4Q9`. Generation excludes ambiguous `I`, `O`, `0` and `1`, retries collisions and shares the owner-promo registry lock. Original generated `PARTNER` codes receive a stable short replacement on first dashboard display, enrollment, claim or referral restoration; `legacyCode` keeps the original long links valid. Manually selected codes retain their spelling, including codes matching the old generated format. Allocation checks partner codes and aliases, owner, configured, campaign, personal reward and referral codes. Ordinary promotions remain ordinary promotions: format alone never assigns partner attribution. Input accepts lowercase too.

Only the saved account `elyornishonboyev000@gmail.com` can manually change partner codes in Owner dashboard > Partners > Edit promo code. Other owner emails, owner nicknames, roles and ordinary partners cannot use the edit endpoint. Custom codes accept 5–20 Latin letters/digits, for example `SATPREMIUM` or `IELTS2026PREMIUMCODE`. The editor selects the current code for replacement, preserves cursor position while typing and shows a character count; invalid drafts remain editable but cannot be saved. Changes check the previously displayed code to prevent overwriting another editor; retries of an already-saved change are idempotent. `AffiliateCodeAlias` reserves every earlier spelling for the same partner, so old purchases, invitations and pending signed checkout quotes keep working after repeated renames. Changing a code preserves its active/paused status and financial history.

- Copy code shares text to enter at checkout.
- Copy buyer link shares `/premium?promo=CODE`, applying the discount and recording buyer attribution.
- Invite a partner shares `/partners?via=CODE`, linking the inviter after explicit enrollment consent. This does not automatically apply a checkout discount.

Buyer attribution and partner invitations are separate. Pending partner invitations survive signup in session storage. A buyer can have one code owner; reapplying the same code is idempotent. Self-referrals and switching code owners are rejected. A partner's inviter is fixed on first enrollment. Self-invitations, cycles, inactive invitations and retroactive bonuses are rejected. Pausing a code stops new claims and invitations while preserving confirmed earnings and reports.

Checkout distinguishes own codes, paused partner codes (`PARTNER_CODE_INACTIVE`), missing/expired codes and temporary connection failures. An already-linked account restores its saved active partner code and keeps the original attribution; it never switches partners. Failures also appear next to the checkout code field; payment waits for successful correction or an explicit choice to continue without a code. Removing an unsuccessful code clears the URL and notice, refreshes the full-price quote and ignores late responses. Ordinary URL promotions retain underscores and do not claim a partner. Both checkout and the general promo box offer the same recovery for an existing partner.

## Confirmed purchases and one-level bonuses

A partner code gives the buyer 20% off the full invoice, without stacking a wheel discount. The signed account-bound quote must match at checkout. The selected product and promo survive signup; returning to checkout does not automatically charge a card. Card details are entered on the payment provider's page.

Once a partner code is confirmed or its saved referral is restored, the Pro and Elite cards show the original price crossed out, the discounted price and a promo-specific −20% badge for every billing period. This uses the same integer-cent rounding as checkout and replaces the wheel preview. Unknown, paused, self-referral and rejected codes do not display the partner discount.

The code owner earns 20% of the actual payment. Their direct inviter receives a platform-funded bonus equal to 10% of this sales commission, additional to the code owner's earnings. Amounts round down to the smallest currency unit. UZS and USD remain separate.

Example: a 100,000 UZS invoice becomes 80,000 UZS. The code owner earns 16,000 UZS; their inviter earns an additional 1,600 UZS.

If A invites B and B invites C, A receives a bonus only from B's own sales, never from C's sales or B's partner bonuses. Enrollment alone earns nothing. A sponsor buying through their own invited partner receives no self-bonus.

Commission and bonus are created in the same transaction that confirms payment and activates access. Pending, failed and canceled invoices earn nothing. A unique payment commission and unique bonus-to-commission link prevent duplicate callback credits. Orders created before the inviter connection do not generate retroactive bonuses.

## Dashboard and withdrawal qualification

The learner dashboard shows an invited partner's code, separate UZS/USD balances, buyer qualification progress and an Open partner dashboard link above the learning cards. A paused code keeps this entry and previous earnings visible. Partner status is resolved from the signed-in account's Gmail, refreshed on focus/online/visibility and every 30 seconds while visible, and cleared from view immediately when switching accounts. Ordinary accounts receive no partner card; failed checks offer a retry.

The private dashboard shows own-sales earnings, bonus earnings, transferred amounts, balances, buyer signup/application dates, purchases and bonus history. The direct partner table shows names, join dates, buyer counts, paid purchases, own-sales earnings and the viewer's bonus. Bonus history shows the source partner, plan, actual payment, source commission, bonus and timestamp. Buyer contact details are private. Tables are paginated; dates use Tashkent time.

Withdrawal requires **five distinct confirmed buyer accounts** across own sales and direct sales generating the inviter bonus. A buyer in both groups counts once. Repeated purchases do not add buyers. Unpaid, reversed and third-level purchases do not qualify. Free partner registrations do not count.

Before five buyers, there is no withdrawal button. At five, it appears but remains unavailable until a payout provider is connected. The API enforces the threshold before returning `PAYOUT_NOT_CONNECTED`. It never reports a transfer that has not happened.

## Reversals and account deletion

After confirming an actual refund with the provider, an owner can select Record a confirmed refund and supply its reference. This records a ledger reversal; it does not send a bank refund, change a subscription or call the provider. Commission and its unpaid inviter bonus reverse atomically. Repeated reversal is idempotent. Already-transferred commission or bonus requires reconciliation and is rejected. Buyer qualification is removed unless another qualifying purchase remains.

Deleting a buyer removes identity/referral but preserves an anonymized commission and opaque buyer grouping key. Deleting a source partner removes their own ledger and identifying relation while preserving the surviving inviter's earned bonus snapshot. Pausing participation preserves all history.

## Automatic card payout prerequisite

The owner has not connected a business payout service. `payoutReady` and `canWithdraw` remain false. Earnings are recorded as `WAITING_SETUP`. Raw card numbers are not collected or stored; payment-acceptance credentials are not outgoing-transfer credentials.

Activation requires the bank/payout provider's business account, outgoing-transfer API documentation and credentials, hosted/tokenized recipient enrollment, a USD settlement policy, idempotent transfers, durable retries and status reconciliation. Only provider-confirmed success may mark earnings transferred. Provider charges must not silently reduce the promised partner share.

## Deployment and checks

Backend startup runs `prisma migrate deploy`. Migration `20261216090000_affiliate_partners` introduces the original ledger. Migration `20261217120000_public_partner_program` adds consent, sponsor connections, one-level bonus snapshots, reversals and buyer grouping backfill. Migration `20261219090000_short_partner_codes` adds the unique legacy alias; short replacements are allocated by the API so server-configured codes are excluded too. Apply these before serving the API. IELTS content and exam timers are unaffected.

Migration `20261219120000_partner_code_aliases` adds the unique alias registry for manual edits; it must be applied before serving code changes or resolving renamed codes.

`npm run test:affiliates` covers backend build, API rules, PGlite migrations, components and desktop/mobile browser scenarios. Billing, owner-promo and account-deletion regressions provide additional coverage. Browser fixtures never create live accounts, make payments or transfer funds.
