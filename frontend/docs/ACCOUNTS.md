# H2: authentication and account management

Issue [#51](https://github.com/abdullah-hassib/giu-travel-platform/issues/51), ACC-01/04/05/06/08/09/10/12/19. H2 is based on develop `9eea69c`, containing the reviewed H1 merge from PR #57. The branch is `feature/m2-h2-accounts`; its PR targets develop, requires review and is not auto-merged. H1's historical verification stays in [H1_VERIFICATION.md](H1_VERIFICATION.md).

## Routes and real backend contracts

| Page | Request | Confirmed contract |
| --- | --- | --- |
| `/register` | POST `/api/auth/register` | Only `{ fullName, email, password, termsAccepted: true }`. Returns 201 with sanitized identity directly. No login/session creation. Confirm password is client-only and never sent. |
| `/login` | POST `/api/auth/login` | Reuses H1's `{ user }` response, cookie/session provider, real role codes and safe returnTo logic. 401 invalid credentials/suspension and 429 server lockout have separate messages. No client counter or invented timer unlocks the account. |
| `/account/password` | PATCH `/api/auth/change-password` | Only `{ currentPassword, newPassword }`; 204 revokes sessions and clears cookies. Identity preflight can refresh expired access before submission. Wrong-current-password 401 is displayed adjacent to that field without a blind rotation or loss of the still-valid session. |
| `/account` | GET/PATCH `/api/users/me` | Public identity shape, no-store. PATCH sends only changed `fullName`, `phone`, `preferredCurrency`. Blank phone becomes null. Preferred currency can remain unset, but an existing preference cannot be cleared with null/empty because the backend rejects that. |
| `/account` danger zone | DELETE `/api/users/me` | Confirmed 204 ends session UX and returns to `/`. A 409 upcoming-Confirmed-booking rejection leaves the account/session unchanged, preserves unsaved form values and keeps a recoverable dialog open. |

Contracts were inspected directly in [auth DTOs](../../backend/src/modules/auth/dto/auth.dto.ts), [AuthController](../../backend/src/modules/auth/auth.controller.ts), [profile DTO](../../backend/src/modules/users/dto/update-profile.dto.ts), [UsersController](../../backend/src/modules/auth/users.controller.ts), [password service](../../backend/src/modules/auth/auth.service.ts), [account lifecycle service](../../backend/src/modules/auth/account-lifecycle.service.ts) and [reference DTOs](../../backend/src/modules/reference-data/reference.dto.ts). Swagger decorators and actual implementation were read; no running private backend Swagger endpoint was assumed verified.

## Validation, sessions and integration

Name is trimmed and 2–100 Unicode characters. Email validation and Unicode length counting use `validator` 13.15.35, matching the installed backend validation dependency. Passwords are 8–128 characters, with at least one Unicode letter and ASCII digit, matching the DTO regex. Phone uses `libphonenumber-js/max` 1.13.16 and the same no-default-region parser as the backend's IsPhoneNumber decorator; include the international country code. The server is still authoritative. Backend messages are shown as escaped text, with known field-prefixed errors adjacent to inputs. 409 duplicate email maps to the email field.

Password inputs are uncontrolled. FormData/request serialization is transient; passwords are cleared from the DOM on submission and removed from FormData afterward, and never enter React state, URLs, logs or storage. Confirm-password values are never sent. Successful registration guides users to login and preserves a safe internal returnTo. Successful password change redirects to `/login?reason=password-changed`; this fixed informational notice carries no credentials or authorization. Forced-change sessions can use the password form but not the profile or role workspace.

H2 reuses `api.request`, `useAuth`, `SessionGuard`, H1 UI components and global black/red/gold tokens. It adds no second client, provider, middleware cookie reader or token store. `retryUnauthorized: false` is limited to the credential-check mutation after a normal identity preflight: its business 401 must not be treated as access expiry. Other protected requests retain H1's one-refresh/one-retry behavior; 403 never refreshes. `endSession` broadcasts only the existing expiry signal and performs a fixed internal document navigation after 204, avoiding competing private-guard/public redirects. Profile saves refetch shared identity; cross-tab identity changes remount profile/password forms so the previous user's draft does not remain visible.

## Kuwaity currency-selector swap point

No shared selector was present at the inspected baseline. H2 provides `@/components/accounts/currency-select`, backed by `@/lib/accounts/currencies` and the existing public API client. It reads every `/api/currencies?page=N` page using actual `{ data: [{ code }], meta: { page, limit: 10, total, totalPages } }`. Runtime shape checks reject malformed data; a 100-page safety bound avoids unbounded requests. No application currency list or location/reference dataset is duplicated.

Loading/failure/empty states disable currency changes, offer retry and preserve the saved preference. Name/phone editing remains available. A preference returned by the profile can be displayed as saved even when its options cannot be loaded; this is not a fabricated reference option. Only service-returned codes can be submitted as a new selection.

When Kuwaity supplies the shared selector, replace this adapter with it while preserving controlled `value`, `onChange`, valid-option feedback, disabled/error states and nullable-existing-preference semantics. Do not change backend reference modules or add private keys. `@/lib/accounts/validation` holds shared client validation/error mapping. Existing account navigation is enabled only for real routes.

## Verification and limits

Run from frontend: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, then `npm run build` to restore the normal localhost:3000 rewrite after synthetic tests. Test fixtures use only ports 3101/4310 and synthetic users, including deliberately rejected credentials. Fixture password hashing/lockout/account behavior simulates API outcomes; it is not proof of NestJS internals or a production authentication implementation.

Real NestJS/Atlas end-to-end registration/login/profile/password/deactivation and production HTTPS remain unverified without explicit runtime approval and an available designated backend. No private .env contents, shared database operation or Stripe flow is needed for these controlled checks. Backend and teammate modules remain unchanged. Higgsfield work is outside this account slice and remains deferred independently.

### Actual delivery checks — December 8, 2026

Node 24.21.0, npm 11.19.0, Next.js 16.5.0, React 19.3.1 and Playwright 1.65.2/Chromium. The complete current source was checked after reconciling H2 with the merged H1 develop baseline.

| Check | Recorded result |
| --- | --- |
| Clean `npm ci` | Passed; 362 packages installed, 363 audited, zero reported vulnerabilities. The inherited ESLint 9 deprecation notice remains. |
| `npm run lint` | Passed with zero warnings. |
| `npm run typecheck` | Passed: route type generation and strict `tsc --noEmit`. |
| `npm test` | **54 passed**, exit 0, no retries, 43.6 seconds: 18 contract checks and 36 browser checks. Includes 24 added H2 cases and the 30-case H1 regression. |
| `npm run build` | Passed after tests, restoring the normal localhost:3000 API rewrite. `/register`, `/account` and `/account/password` build successfully. |
| Visual/keyboard checks | Reviewed 320px registration/profile and 768px registration screenshots with synthetic data. H1 public/login coverage also checks 320/390/768/1440px, cookie scope, keyboard dialog behavior, skip link and reduced motion. |

Passing coverage includes registration field/Unicode boundaries, exact DTO payload/no auto-login, duplicate email, signup/sign-in links, server failures, lockout/suspension, safe returns, forced moderator changes, re-login/session revocation, wrong-current-password business 401, expired-access preflight, profile persistence/phone clearing/shared identity, invalid phone/currency, server error preservation, reference failure/empty/pagination/malformed data, cross-tab draft isolation, deactivation success/409, and 401/403 behavior. These are controlled integration results, not live NestJS/Atlas acceptance.

Earlier nonpassing runs were test-setup corrections: the password test initially counted the new guest document's failing bootstrap refresh together with its successful preflight rotation; the cross-tab test initially tried to fill a login form H1 correctly redirects for an authenticated tab. The final tests distinguish those cases and the entire suite was rerun successfully. Existing local generated frontend/AGENTS.md was preserved outside the H2 commit.
