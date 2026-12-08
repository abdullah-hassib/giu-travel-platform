# H3 shared checkout and owner status

Issue [#52](https://github.com/abdullah-hassib/giu-travel-platform/issues/52), PAY-01/02/03/04. This frontend slice uses the existing backend contracts without modifying booking, payment, refund, authentication or authorization modules. H7 Phase A integrates develop `5341619` (merged H1/H2/H4/H5/H6) into H3 PR #60 for review. Draft flight PR #58 and other teammate frontend contributions remain separate. See [the conflict-resolution and acceptance record](H3_INTEGRATION.md).

## Team entry points

After MK's hotel reservation or Adham's flight booking API returns a real hold, extract its ID according to that module's actual response contract, then navigate:

```tsx
import { checkoutPath } from "@/lib/checkout/navigation";
import type { BookingType } from "@/lib/checkout/contracts";

// Inside your client booking-success handler; bookingId is the real API ID.
const type: BookingType = "hotel"; // Adham uses "flight".
router.push(checkoutPath(type, bookingId, "/my?tab=bookings"));
```

No booking creation response envelope is assumed here. The helper validates `flight | hotel`, requires a 24-hex MongoDB ID and normalizes its case. Return destinations use H1's internal-URL validation; external, API, framework, login and checkout/payment/refund loops fall back to `/my`. Callers own booking creation, cancellation and their own booking-list routes. Those feature pages are not wired or modified by H3.

| Stable import / route | Purpose |
| --- | --- |
| `@/lib/checkout/navigation` | `checkoutPath`, `checkoutReturn`, validated `bookingApiPath`. |
| `@/lib/checkout/contracts` | `BookingType`, `Booking`, `PolicyReview`, `Payment`, `Refund`, runtime parsers. `Booking` is a minimal normalized projection, not the entire booking DTO. |
| `@/lib/checkout/state` | `canPay`, `settlementConfirmed`, snapshot association checks and USD minor-unit formatting. |
| `@/components/checkout/policy-review` | `PolicyDetails({ review })` for the owned server policy snapshot. |
| `@/components/checkout/payment-summary` | `PaymentSummary({ payment, booking })`, `RefundSummary({ refund })`; caller must fetch/validate owned data first. |
| `/checkout/flight/:bookingId`, `/checkout/hotel/:bookingId` | Shared guarded checkout. Optional safe `returnTo` query. |
| `/payments/:paymentId`, `/refunds/:refundId` | Guarded owner status, manual refresh and bounded read-only polling. |

Do not create a second auth client/provider or initialize Stripe independently in booking modules. H3 reuses `api.request`, `useAuth`, `SessionGuard`, shared buttons/status components and the black/red/gold CSS system. Status/policy presentation components are not authorization boundaries.

## Actual API contracts

Paths below include `/api` for clarity. `api.request` callers omit that prefix. Authentication uses H1's same-origin rewrite and backend HttpOnly cookies; frontend routes never read these `/api`-scoped cookies on page requests.

| Request | Body / response used |
| --- | --- |
| `GET /api/flight-bookings/:id` | Owned booking `id`, `reference`, `status`, `totalAmountMinor`, `currency`, `holdExpiresAt`. |
| `GET /api/hotel-bookings/:id` | Booking `id`, `reference`, `status`, `totalMinor`, `currency`, `holdExpiresAt` (nullable outside a pending hold). Owner-only policy/payment APIs additionally constrain checkout. |
| `GET /api/bookings/:type/:id/policies` | `bookingType`, `bookingId`, `providerId`, `amountMinor`, `currency`, `holdExpiresAt`, `policyToken`, `policies`, `canAccept`, `accepted`, `acceptedAt`. |
| `POST /api/bookings/:type/:id/accept-policies` | Exact `{ accepted: true, policyToken }`; returns the policy review. |
| `POST /api/payments` | Exact `{ bookingType, bookingId }`; 201 `{ payment, clientSecret: string | null }`. |
| `POST /api/payments/:id/retry` | Exact `{}`; 200 same attempt shape, preserving the logical payment. |
| `GET /api/payments/:id` | Owned public payment, without a client secret. |
| `GET /api/refunds/:id` | Owned public refund. No cancellation or refund mutation is added. |

`Payment` includes `id`, booking references, `amountMinor`, `currency: USD`, `status`, `fulfillment`, nullable `stripePaymentId`, `holdExpiresAt`, `policiesAcceptedAt`, and `refunds`. Fulfillment is `pending | confirmed | expired`. Stripe states are `creating`, `requires_payment_method`, `requires_confirmation`, `requires_action`, `processing`, `requires_capture`, `canceled`, `succeeded`.

Refunds expose `id`, `paymentId`, booking references, minor-unit USD amount, `Pending | Refunded | Failed`, and `user_cancellation | provider_cancellation | late_payment`. Runtime parsers reject unsupported values, invalid IDs/dates/amounts, or mismatched booking/payment/refund references, and discard unrelated private fields. Displayed amounts and policies come from these responses, never frontend totals or hardcoded commercial data.

Source contracts: [payment DTOs](../../backend/src/modules/payments/dto/payment.dto.ts), [policy DTOs](../../backend/src/modules/payments/dto/booking-policies.dto.ts), [booking adapter](../../backend/src/modules/payments/booking-payment.adapter.ts), [flight view](../../backend/src/modules/flight-bookings/dto/flight-booking-view.dto.ts), [hotel view](../../backend/src/modules/hotel-bookings/booking-view.ts). Actual source remains authoritative.

## Payment lifecycle and recovery

1. After the traveler UX guard passes, fetch the owned booking and policy review through the browser API client. Page/RSC output contains no private payment data; all reads use H1's `cache: no-store` transport. NestJS owns authorization, account restrictions and ownership.
2. Show the server cancellation tiers and either segment baggage or hotel local check-in/out times, USD amount and UTC hold deadline. The checkbox starts unchecked on every mount, including previously accepted/reloaded bookings.
3. On explicit continuation, re-read the booking/review, reject changed tokens/amounts/holds, submit exact acceptance and validate the returned accepted token, then request the backend payment attempt. Nothing mutates automatically on mount or reload. Synchronous locks prevent repeated initiation and Stripe submission within the page.
4. Keep the attempt's client secret in transient component memory only, initialize official Stripe Elements, validate the Element and re-read the backend hold/policies before `confirmPayment`. Stripe owns raw card data. No secret is used as a React key, URL, log, analytics value, storage entry or persisted cache. Leaving the page or identity change discards component state.
5. Ignore the returned client PaymentIntent as confirmation. Clear the secret and read the backend payment **and** booking. Confirmation requires all three: payment `succeeded`, fulfillment `confirmed`, and booking `Confirmed` or `Completed`. A pending backend result stays pending, even after client success. Backend signed-webhook processing remains responsible for settlement, inventory and late-payment refunds.
6. Read-only polling is bounded to 20 checks at roughly three-second intervals; explicit refresh remains available. Checkout polling pauses during initialization/submission/errors. Network errors never automatically repeat payment mutations. Processing/creating/capture/succeeded/canceled states do not enable a charge or retry.
7. A recoverable unpaid attempt may use the backend `/retry` endpoint after fresh explicit acceptance. Null client secrets show reconciliation/status rather than an unusable Element. Expired/terminal bookings cannot initialize, confirm or retry, and the UI never extends a hold. If a hold expires during SDK authentication, preserve the in-flight Element and let the backend reconcile its result; do not interrupt or repeat the charge.
8. Reload loses the in-memory payment ID/secret. Public booking views do not expose a payment ID, so fresh review/consent calls the backend's existing idempotent create/reuse flow. It does not invent a lookup endpoint, retain credentials or create a new logical payment client-side. Once known, a nonsecret payment-ID status link supports direct reloadable monitoring.

Stale policies or other 409 conflicts clear consent and require fresh review. 404/403 and unavailable/503 responses show denial/recovery, not invented data. H1 handles protected 401 with at most one serialized refresh/retry; 403 never refreshes. Session expiry/role changes remove private children. Booking/payment reads are separate requests, so brief settlement disagreement is displayed as pending until refreshed; it never becomes optimistic confirmation.

## Stripe configuration and boundary

Use Node 24. Install from the lockfile with `npm ci`. Application dependencies are official `@stripe/stripe-js` and `@stripe/react-stripe-js`; the pure loader fetches Stripe.js from Stripe when needed. Configure only `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...` privately for the frontend build. Missing, live or secret-prefixed keys block initialization. `NEXT_PUBLIC_` is public build-time configuration; rebuild after changing it. Backend `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` must remain private to NestJS and are never needed by this source.

The current backend gateway allows **cards only**. The client uses `stripe.confirmPayment({ elements, redirect: "if_required" })` without a `return_url`, avoiding Stripe's automatic client-secret query parameters in application URLs. Stripe handles supported card authentication inside its flow. Redirect-based payment methods require a separately reviewed return-route and secret-handling design before the backend enables them; this slice does not claim to implement them.

Official references: [React Stripe.js Elements](https://docs.stripe.com/sdks/stripejs-react?ui=elements), [confirmPayment](https://docs.stripe.com/js/payment_intents/confirm_payment?type=card), [public/test key types](https://docs.stripe.com/keys).

## Verification

The original H3-only validation on December 8, 2026, Node 24 passed **57 checks (20 contracts, 37 Chromium)**, comprising 27 H3 checks plus H1's 30, along with clean installation, lint, strict typecheck and production build. Synthetic checkout screenshots were inspected at 320/768 pixels. This historical count is not the current combined suite; see [H7 Phase A validation](H3_INTEGRATION.md) for integration results.

The test harness runs a real production Next.js app against an isolated synthetic HTTP backend. Playwright supplies a test-only Stripe.js script boundary stub; the application contains no demo-payment path or SDK substitute. Tests cover both booking types, exact acceptance/create bodies, stale token 409, expiry, decline/retry, duplicate clicks, reload/backend reuse, null secrets, processing, required-action/network outcomes, pending-versus-confirmed settlement, all refund states, unauthorized/foreign resources, safe returns, mobile layouts and H1 cookie/refresh regressions.

The synthetic settlement endpoint changes the fixture's backend state. It **does not deliver or verify a signed webhook**. These results do not prove real NestJS/Atlas ownership, Stripe-hosted Element behavior, 3DS/bank authentication, Stripe network errors or production HTTPS deployment. No private backend environment file, real Stripe operation, shared database, live-mode charge or teammate module was used or changed. Real Stripe test-mode/NestJS acceptance remains pending explicit user approval, available backend and privately configured matching test-mode keys/listener. Do not reuse the historical M1 acceptance report as proof of H3 browser behavior.

`npm test` refuses private frontend environment files, uses only synthetic fixture credentials, disables traces/videos, and temporarily builds against the fixture upstream/public test key. After tests, run `npm run build` to restore the normal production upstream (`http://localhost:3000` by default) and actual build configuration. Do not run the fixture build as your normal application.
