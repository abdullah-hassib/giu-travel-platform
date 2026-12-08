# H4 — Administrator dashboard

Issue [#53](https://github.com/abdullah-hassib/giu-travel-platform/issues/53): ACC-07a/11/13/14/15/16/17 and shared GEN-02/03/04/05. ACC-18 content moderation/reporting and audit screens remain with MK/Omar. H4 branches from H2 `39e68ae` because [PR #59](https://github.com/abdullah-hassib/giu-travel-platform/pull/59) is unmerged. Its PR targets `feature/m2-h2-accounts`, not the backend-only base or the separate H3 checkout branch. After H2 merges, retarget H4 to develop, reconcile its diff and rerun checks; do not merge automatically.

## Routes and ownership

| Route | Implemented behavior |
| --- | --- |
| `/admin` | Existing role workspace plus real links into the four administration workflows; no fabricated statistics. |
| `/admin/accounts` | Name/email search, exact role/status filters, fixed ten-row pagination, registration date, confirmed suspend/reactivate and administrator temporary-password reset. |
| `/admin/moderators` | Create one airline/hotel moderator assigned to one real matching provider; mandatory first-login password change. |
| `/admin/providers` | Validated existing provider ID/type, confirmed deactivate/reactivate commands; last status shown only after backend 204. |
| `/admin/bookings` | Read-only globally combined flight/hotel list, type/status/start-date filters and fixed ten-row pagination. |

All children reuse the existing `/admin/layout.tsx` and `WorkspaceLayout` with `SessionGuard roles={["admin"]}`. No new auth provider, independent client/token handling or cookie-path assumptions are introduced. Identity comes from H1's real `/auth/me` protocol. A changed user remounts H4 content, clearing old-user lists/forms/dialogs. H2 supplies the forced-password screen and backend-enforced action restrictions.

Private lists load through the existing browser `api.request` with no-store, timeout and serialized 401 refresh/retry. No private data is fetched in a public/server component, embedded into shared caches or persisted in browser storage. UX guards hide private children for guests, denied roles and mandatory password change. NestJS role/account/ownership checks remain authoritative. A 403 is displayed without refresh; 404/409/503 and other failures use recovery states. Mutations are never optimistically applied, and no blind network/5xx mutation retry is added.

## Inspected backend contract

Paths below include `/api`; code passes API-relative paths to H1's shared transport.

| Endpoint | Input and successful output |
| --- | --- |
| `GET /api/admin/accounts` | `page`, trimmed literal `search`, `role`, `status`; `{ data, meta }`, limit 10. Each row: `id`, `fullName`, `email`, `roles`, `status`, nullable `createdAt`. No auth/profile parser is used because this projection omits phone/currency/forced-change fields. |
| `PATCH /api/admin/accounts/:id/suspend` | No user-supplied fields/body; 204. |
| `PATCH /api/admin/accounts/:id/reactivate` | No user-supplied fields/body; 204. |
| `POST /api/admin/users/:id/reset-password` | Only `{ password }`; 204 revokes target sessions and sets `mustChangePassword=true`, preserving account status. |
| `POST /api/admin/moderators` | Only `{ fullName, email, password, role, providerId }`; 201 sanitized `id`, `fullName`, `email`, `role`, `providerType`, `providerId`, `mustChangePassword:true`. |
| `PATCH /api/admin/providers/:type/:id/deactivate` | Type `hotel | airline`, valid ObjectId, no fields/body; 204. |
| `PATCH /api/admin/providers/:type/:id/reactivate` | Same contract; 204. |
| `GET /api/admin/bookings` | `page`, optional `type: flight | hotel`, `status`, inclusive start-date `from`/`to` as real `YYYY-MM-DD`; `{ data, meta }`, limit 10. Omitted type combines both before global sort/count/page. |

Booking rows contain `id`, `type`, nullable `reference`, `user:{id,name}`, `provider:{id,name}`, `dates:{from,to}`, `amountMinor`, `currency:USD`, `status`, nullable `createdAt`. USD cents are formatted without recalculating totals. Hotel end dates are exclusive checkout; flight start is local departure and end is final arrival UTC date. Reversed/invalid date ranges are blocked locally and remain validated by NestJS. Identifiers are displayed inline; this page does not send administrators to traveler checkout/detail routes or invent an admin detail API.

Runtime parsers project only required public fields, reject malformed rows/metadata, validate references/statuses and enforce fixed ten-row results. Missing registration dates display “Not available.” Accounts preserve server filters when changing page; applying new filters resets to page 1. Filtered empty/out-of-range pages use actual totals, and stale/aborted reads cannot replace a new filter result. Lists refetch after successful mutations; read failure hides the previous list and provides explicit recovery. In-memory filters intentionally reset when leaving the screen.

Inspected source and Swagger decorators: [administration controller](../../backend/src/modules/administration/administration.controller.ts), [accounts query/projection](../../backend/src/modules/administration/dto/accounts-query.dto.ts), [moderator DTO](../../backend/src/modules/administration/dto/create-moderator.dto.ts), [provider commands](../../backend/src/modules/administration/provider-actions.controller.ts), [booking controller](../../backend/src/modules/administration/admin-bookings.controller.ts), [booking DTO](../../backend/src/modules/administration/dto/admin-bookings.dto.ts), [combined booking service](../../backend/src/modules/administration/admin-bookings.service.ts). No running private Swagger service or shared database was read.

## Safe mutations and temporary passwords

Administrator targets never get suspend/reactivate/reset buttons. Self-deactivated accounts never get suspension/reactivation; backend 409 remains authoritative for concurrent state changes. Reset remains available to non-admin traveler/moderator targets, including inactive accounts supported by the backend; its dialog explicitly says status is preserved.

Suspend/reactivate/reset and provider actions use H1's native `ConfirmDialog`, with safe Cancel focus, Escape/cancel and pending controls. Synchronous locks prevent repeated dispatch. A failed command retains its dialog/error without pretending a changed status. A provider command success records the last backend-confirmed result, not a continuously authoritative provider directory; another administrator may change it later.

Passwords use uncontrolled DOM fields, not React/global/session/storage state. Validation reuses H2's Unicode-aware 8–128 character, letter-plus-digit rules, name length and email validation. Password values enter transient FormData/request serialization only, inputs clear before requests, FormData deletes the password in finally, and cancellation unmounts/clears the form. Credential endpoint errors map actual HTTP statuses to safe explanations without echoing arbitrary response bodies. Network/lost-response uncertainty asks the administrator to check Accounts before retrying. Success does not claim audit/notification delivery or display a temporary password. Backend hashing, session revocation, outbox and provider assignment transactions remain untouched.

## Provider and teammate extension points

There is no suitable administrator provider-list API in this baseline. Airline controllers expose detail by ID but no list; public hotel search excludes inactive providers and requires search/stay criteria. Neither is fabricated into an admin directory. Moderator assignment therefore has an explicitly labelled ObjectId input. The server checks exactly one matching provider; 404 reports a missing/mismatched assignment and 409 duplicate email/assignment. Provider commands similarly require an existing matching ID and do not claim to look up names or initial status.

MK owns hotel/room forms; Adham owns airline/flight forms. Their **reviewed** creation/editing routes/components can be linked or embedded in `@/components/admin/providers`. No assumed route is activated before that feature exists. Their code/PRs are not modified or merged by H4.

The existing navigation registry reserves `/admin/reports` (MK content moderation/reporting) and `/admin/audit` (Omar audit history). These entries stay unavailable until owner pages are integrated. When ready, mount child pages under the existing administrator layout and enable their registry entry; do not add another root layout/provider/auth client. H4 supplies no fake tables or audit/report APIs.

Shared imports: `@/lib/admin/contracts` for validated view types and parsers; `@/components/admin/shared` for identity reset, headings, status badges, labelled selects and list states. Existing `@/components/ui/{button,form-field,status,confirm-dialog,pagination}` and global tokens remain canonical. Tables have labelled, focusable horizontal scroll regions so narrow screens do not overflow the document; forms and navigation remain responsive.

## Verification

On December 8, 2026, Node 24.21.0: `npm ci` passed with zero reported vulnerabilities (the inherited ESLint 9 deprecation notice remains). Lint with zero warnings, strict typecheck, the normal production build and all **76 controlled checks (23 contract, 53 Chromium)** passed. H4 adds 22 checks (5 contract, 17 browser) while preserving all 54 H1/H2 checks. The first run exposed four ambiguous test alert selectors and a real mobile sidebar overflow; both were corrected before the final full run. Inspected synthetic 320px account and 768px provider screenshots; all four screens are checked for document overflow at 320/768px.

Tests use only the production-built local Next application, synthetic HTTP fixtures and synthetic accounts on ports 3101/4310. The test-only `admin-fixture.mjs` integrates with the H2 fixture to demonstrate temporary-password reset/provisioning and forced change; it does not import or execute real NestJS transactions. They cover admin-only/direct URL access, account search/role/status/page reset, protected targets, suspend/reactivate success/failure/cancellation and bodyless 204s, safe password reset/error handling and forced change, moderator creation/duplicate email/wrong provider type, both provider status types/actions/404, globally combined booking pagination and exact filters, reversed dates, loading/empty/failure recovery, 401 refresh versus 403, and mobile/tablet layouts.

Actual NestJS/Atlas authorization, session revocation transactions, provider fences/outbox delivery and production HTTPS acceptance remain unverified by these fixtures and require explicit user approval and a designated running backend. No private `.env` content, real credentials, shared database write or Stripe operation is needed or authorized by this slice. No backend module, main branch, H3 or teammate branch is modified. After fixture tests, run a normal `npm run build` to restore the localhost:3000 production rewrite.
