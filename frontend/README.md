# GIU Travel frontend

GitHub [issue #50](https://github.com/abdullah-hassib/giu-travel-platform/issues/50), M2 / Hassib H1, provides the shared Next.js App Router / React / strict TypeScript foundation, cookie sessions, layouts and guarded role-home shells. [H2 / issue #51](https://github.com/abdullah-hassib/giu-travel-platform/issues/51) adds accounts; read [ACCOUNTS.md](docs/ACCOUNTS.md). [H4 / issue #53](https://github.com/abdullah-hassib/giu-travel-platform/issues/53) adds administration; read [ADMINISTRATION.md](docs/ADMINISTRATION.md). [H5 / issue #54](https://github.com/abdullah-hassib/giu-travel-platform/issues/54) adds the private itinerary editor, budgets and FX; read [ITINERARIES.md](docs/ITINERARIES.md). These are merged into develop. [H6 / issue #55](https://github.com/abdullah-hassib/giu-travel-platform/issues/55) adds public discovery/detail, sharing/cloning and private itinerary-derived hotel/flight search; read [PUBLIC_ITINERARIES.md](docs/PUBLIC_ITINERARIES.md). H3 / issue #52 adds shared Stripe checkout and owner payment/refund status; read [CHECKOUT.md](docs/CHECKOUT.md). H3, Adham’s flight flows, Omar’s notifications/audit history, MK’s hotels/community/moderation and Kuwaity’s references are integrated in develop.

MK (M2) adds hotels, hotel bookings and reviews, the hotel moderator workspace, the blog/community pages and the admin report queue; read [MK_HOTELS_COMMUNITY.md](docs/MK_HOTELS_COMMUNITY.md). MK’s change includes five read endpoints to the backend, so run both applications from the same integrated commit. See the [final checklist](../docs/M2_FINAL_CHECKLIST.md).

## Install and run

Use Node 24, following the repository `.nvmrc`, and npm. From `frontend/`:

```powershell
npm ci
npm run dev
```

Open **http://localhost:3001**. NestJS remains **http://localhost:3000**, with Swagger at http://localhost:3000/api/docs. Start the backend separately using [its existing instructions](../backend/README.md). Keep the same browser hostname throughout; do not mix localhost and 127.0.0.1. H1 does not start or modify Atlas, seed accounts or create private configuration.

The default upstream needs no environment file. `API_PROXY_ORIGIN` may select another HTTP(S) origin when starting/building Next; it is server-side configuration, without `NEXT_PUBLIC_`. The placeholder [environment template](.env.example) contains no credentials. Never copy backend secrets into this frontend. Next rewrites are fixed in the **build**: rebuild after changing the upstream for `npm start`.

For checkout, configure **only** a Stripe test-mode public key as `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` in your private frontend environment or build environment. It is deliberately public browser configuration. Missing keys, live keys and secret-key prefixes disable payment initialization. Never copy `STRIPE_SECRET_KEY` or `STRIPE_WEBHOOK_SECRET` into Next.js. Rebuild after changing the public key. No key is supplied by this repository, and this work does not read or create private environment files.

```powershell
npm run lint
npm run typecheck
npm run build
npm start
```

Production also listens on port 3001. A production deployment requires HTTPS, the backend's production Secure-cookie settings and a reviewed reverse-proxy/trust configuration; localhost HTTP tests do not verify those deployment details.

## API boundary and cookies

`next.config.ts` implements an external rewrite from `/api/:path*` to the fixed NestJS origin, preserving `/api`. Browser code calls only relative same-origin URLs. There are no Next route handlers or new CORS rules in the shared transport. Destination credentials, query strings and paths are rejected in the configured upstream. Browser-supplied URLs cannot choose it.

The backend contract was checked against [API_CONVENTIONS.md](../backend/docs/API_CONVENTIONS.md), [AuthController](../backend/src/modules/auth/auth.controller.ts), [auth DTOs](../backend/src/modules/auth/dto/auth.dto.ts), [cookie helpers](../backend/src/modules/auth/security/session-cookie.ts), [user schema](../backend/src/modules/users/schemas/user.schema.ts) and [public identity projection](../backend/src/modules/users/users.service.ts). Actual source takes precedence over older proposed conventions. Do not apply the old generic pagination default to endpoint-specific fixed-ten-row responses.

| Operation | Actual contract |
| --- | --- |
| `POST /api/auth/login` | JSON `{ email, password }`; 200 `{ user }`, two Set-Cookie headers. No automatic refresh on failed login. |
| `GET /api/auth/me` | Sanitized user directly; active access cookie required. |
| `POST /api/auth/refresh` | No token/body; browser sends refresh cookie. 200 `{ user }`, both credentials rotate. |
| `POST /api/auth/logout` | Browser sends available cookies; 204, both cookies cleared and family revoked. |

Cookies are `giu_session` and `giu_refresh`, **HttpOnly, SameSite=Strict, Path=/api**. Secure is enabled by the backend under production/direct HTTPS. Neither cookie is widened or rewritten. Login/refresh/me use no-store responses. The transport uses credentials same-origin, cache no-store, redirect error and a 15-second request timeout; it never reads Cookie/Set-Cookie, supplies bearer tokens or stores authentication credentials. Error bodies support a string or list `message`; proxy HTML/network failures become safe user text. React escapes text; no raw error HTML is rendered. JSON responses, 204 and FormData requests are supported. Callers must supply/validate their actual DTO types; a generic type parameter is not runtime validation.

The uncontrolled login form serializes the password only for its immediate HTTPS/localhost request and clears the input immediately and the transient FormData afterward. Passwords never enter React context/state, global variables, browser storage, URLs, analytics or logs. Sending a password necessarily uses transient request memory; this is not credential persistence. User identity in React is the sanitized public response, not an auth token. No localStorage, sessionStorage, IndexedDB or persisted identity cache is used.

### Refresh and multiple tabs

The shared client takes one origin-scoped **Web Lock** around each protected request and login/logout, including any refresh and retry. Other protected requests queue during rotation, even in another tab. A protected 401 permits one refresh and one retry of the original request. A 403 never refreshes. Login/logout/refresh and explicitly public calls never automatically refresh. Network failures and 5xx are not automatically retried. Mutations may be retried only after 401; NestJS must continue authenticating before a side effect.

This intentionally serializes protected requests for H1 correctness; it sacrifices parallel throughput. Do not create another client, call refresh manually, bypass it with credentialed fetches, or poll `/auth/me` periodically. A lost/failed refresh can have rotated its credential already: automatic refresh is blocked until fresh sign-in, and no blind retry is sent. A BroadcastChannel sends **only** changed/expired/uncertain signals; identity is fetched again from NestJS. Logout/expiry clears the other tab's UX identity. A private-page guard then redirects to login; signing out on a public page leaves it public. No secret or identity value is broadcast or stored. Web Locks require a supported browser and a secure context (localhost works). Without them, identity/login/logout remain usable with a per-tab queue, but automatic refresh fails closed and asks for sign-in instead of racing across tabs.

### Rendering and UX authorization

`Path=/api` cookies **are absent from page requests such as `/admin`**. There is no middleware/proxy.ts auth check, server cookie read or fabricated SSR identity. The root/public/login shells can be statically rendered; identity is fetched after hydration through `/api/auth/me` and revalidated on pathname changes, browser focus and session signals. Private children remain hidden until identity/role checks pass; uncertain identity shows a recovery state. Future private data must be fetched through the browser client after the guard, not embedded into server children/RSC payloads or a shared server cache. NestJS guards, account status, provider assignment and ownership remain the actual security boundary. A role match is not provider authorization.

This issue deliberately does not implement authenticated dynamic SSR; the official PDF's suggested rendering strategies must be justified for future feature pages. Adding it requires an explicit cookie-path/forwarding design review, not a cookie-presence assumption. No user-specific state is statically cached in H1.

## Shared session and route map

`useAuth()` exposes `status: loading | guest | authenticated | error`, sanitized `user`, safe `error`, `reload()`, `login(FormData)` and `logout()`. H2 adds `endSession(destination)` for use only after a confirmed backend 204 from password change/deactivation; it clears session UX across tabs and performs a fixed internal document navigation. It is already provided by the root layout. `SessionGuard` is UX-only, blocks disallowed/unknown roles and respects `mustChangePassword` from the backend. Failed identity/refresh cannot leave a private workspace rendered as authenticated.

| Backend role | Role home | Navigation extension owners |
| --- | --- | --- |
| `traveler` | `/my` | Integrated traveler navigation and feature pages |
| `admin` | `/admin` | Hassib shell/accounts/providers/bookings; MK reports; Omar audit |
| `airline_moderator` | `/moderator/airline` | Adham |
| `hotel_moderator` | `/moderator/hotel` | MK |

The runtime parser checks exact role/status codes and DTO fields. Accounts may contain multiple roles; home priority is admin, airline moderator, hotel moderator, traveler (a documented UI choice). Explicit guards accept their supplied role set. No `moderator` catch-all role is invented. Temporary-password sessions land at H2's working `/account/password` form. Other protected content stays hidden; identity, refresh, logout and password change remain the only backend-allowed operations. A successful change revokes sessions and requires sign-in again.

Guests go to `/login?returnTo=...` preserving path/query/hash. `safeReturnUrl` rejects external/protocol-relative URLs, backslashes, control characters, encoded bypasses and API/Next/login destinations. After sign-in a safe return wins, otherwise the role home is used. A returned route still runs its own role guard; login never grants its permissions. `mustChangePassword` takes priority. Buttons/slots for unfinished features are visibly unavailable, not fake results or dead links.

## Stable imports and teammate extensions

The shared visual identity uses the German flag's black, red and gold with warm neutral surfaces. The public homepage uses a full-width landscape hero and editorial journey section instead of a repeated card grid. Login uses its own full-screen split layout without the public header/footer; workspace pages retain shared navigation. Local original Alpine/Berlin SVG artwork remains in place while Higgsfield generation access is pending, as requested by the user. No Higgsfield asset is claimed generated or integrated. Decorative flight-path and landscape animations finish within five seconds; hover feedback follows user interaction. `prefers-reduced-motion` disables decorative motion. Keep these shared tokens across future domain pages. Illustrated destinations are editorial decoration, not reference selectors or booking results.

All `@/` imports resolve to `frontend/src/`. Use these paths across feature branches:

| Import | Purpose |
| --- | --- |
| `@/lib/api/client` | Shared `api.request<T>("/path", options)`; omit `/api`; protected by default. `access: "public"` only for actual public endpoints. |
| `@/lib/api/contracts` | `User`, `UserRole`, `UserStatus`, `ApiErrorBody`, `PageMeta`, `PageResult<T>`. Domain DTOs belong to their owners. |
| `@/lib/api/errors` | `ApiError.status`, `.messages`, `errorMessage`; map known validation messages to adjacent fields without guessing field IDs. |
| `@/lib/auth/session-provider` | `useAuth`; do not add nested providers for domain modules. |
| `@/lib/auth/routes` | Real role labels/homes, `safeReturnUrl`, `loginUrl`. |
| `@/components/auth/session-guard` | `<SessionGuard roles={[...]}>`; UX only. |
| `@/components/layout/app-shell` | Root `AppShell`, `Brand`; `headerActions` slot for Omar's future NotificationBell. |
| `@/components/layout/workspace-layout` | Shared responsive sidebar/content wrapper, typed `NavigationItem[]`, role UX gate. |
| `@/components/layout/navigation` | One route registry; enable a slot only with a reviewed real page. |
| `@/components/ui/button` | `Button`, `LinkButton`; primary/secondary/quiet/danger, disabled/pending. |
| `@/components/ui/form-field` | Labelled input with inline error/hint and accessible descriptions. |
| `@/components/ui/status` | `Alert` (info/success/error), `PageState` (empty/error/loading), `Skeleton`. |
| `@/components/ui/confirm-dialog` | Native modal, safe initial focus/Escape/focus restore; caller controls open/pending/errors and invokes real mutation. |
| `@/components/ui/pagination` | Server-meta Previous/Next; preserve filters; default business page size remains 10. |
| `@/lib/checkout/navigation` | `checkoutPath(type, bookingId, returnTo?)` for a real server-created hold; safe internal return URL. |
| `@/lib/checkout/contracts` | Runtime-validated `BookingType`, `PolicyReview`, `Payment`, `Refund` and shared public projections. |
| `@/components/checkout/payment-summary` | `PaymentSummary({ payment, booking })`, `RefundSummary({ refund })`; present only validated, owned backend data. |
| `@/lib/admin/contracts` | Validated administration projections, fixed-ten-row page parsers, role/provider/status constants. |
| `@/components/admin/shared` | `AdminIdentity`, `AdminHeading`, `StatusBadge`, `SelectField`, loading/error/empty `ListState`. |
| `@/lib/itineraries/contracts` | Owned itinerary/day/activity/budget/transport types, runtime projections, server-order and summary consistency checks. |
| `@/lib/itineraries/money` | Exact decimal-text/minor-unit parsing and formatting, including JPY and safe-integer bounds. No client FX. |
| `@/components/itineraries/reference-select` | Small API-backed country/city/attraction fallback; documented swap point for Kuwaity. |
| `@/components/accounts/currency-select` | Existing H2 currency adapter. Optional `context="amount"` supports H5 without changing profile defaults; uses the same loader. |
| `@/lib/itineraries/contracts` | H6 `parsePublicItinerary`/`parsePublicPage` require public author/visibility/media scope; H5 `parseItinerary` still requires the current owner. |
| `@/components/itineraries/presentation` | Shared `CityGroups`/`DayHeading` over validated server-derived data. |
| `@/lib/itineraries/search-contracts` | Real hotel/flight query and response contracts plus `HotelHandoff`/`FlightHandoff` callback payloads; no assumed teammate route. |
| `@/components/itineraries/booking-search` | Owner-editor `ItineraryBookingSearch`, with optional reviewed teammate selection callbacks. |

```tsx
"use client";
import { api } from "@/lib/api/client";
import { SessionGuard } from "@/components/auth/session-guard";
// Inside a guarded feature's effect/event, using its real DTO:
// const result = await api.request<ActualDto>("/feature", { signal });
// await api.request<void>("/feature/id", { method: "DELETE" });
// await api.request<ActualDto>("/feature", { method: "POST", json: validatedInput });
// A domain form owns its validation, mutation, success state and confirmation dialog.
```

Use the global CSS tokens/utilities in `src/app/globals.css`; do not introduce another palette, root shell, transport, token store or independent component library. Scoped domain CSS is welcome. System fonts avoid a build-time font-network dependency. Mobile navigation wraps or scrolls within its container, and reduced motion, skip link, labels, focus outlines and native dialog keyboard handling are included. Kuwaity owns reference selectors; there are no duplicate location/currency lists here. H3 establishes `/checkout/[type]/[bookingId]`, `/payments/[id]` and `/refunds/[id]`; booking creation and cancellation stay with MK/Adham. Their callers should use the documented helper after validating their own real booking response, without inventing an envelope or booking ID.

## Controlled verification versus live acceptance

```powershell
npx playwright install chromium
npm test
```

Playwright starts **only** a synthetic HTTP contract server on `127.0.0.1:4310` and a real production-built Next.js on `localhost:3101`. It refuses to reuse occupied servers or load private frontend `.env` files. No test imports/runs NestJS services, connects to Atlas, uses real accounts or sends Stripe traffic. Fixture credentials/identities are synthetic and confined to `tests/`; application pages contain no demo users. H3 intercepts the Stripe.js script in Playwright with a test-only boundary stub while the application imports official Stripe packages. The fixture's settlement transition models a webhook result; it does not deliver or verify a signed Stripe webhook. Test traces/videos are off. Screenshots use public/login or synthetic checkout data only and are ignored.

H4 adds administration contract/browser checks for direct URL protection, fixed-ten-row account and combined booking filters/pagination, confirmed bodyless status changes, protected targets, temporary-password resets and H2's forced-change flow, moderator/provider validation, backend errors, 401/403 handling, loading/empty/recovery and responsive tables. See [H4 verification](docs/ADMINISTRATION.md#verification) for final results and real-backend limits.

H5 adds a controlled create -> multi-day reorder -> activity -> actual multipart photo -> budget/transport -> backend FX summary -> reload journey, plus CRUD, precision, limits, privacy, reference failures and error recovery. Private photo reads use `api.request<Blob>(path, { responseType: "blob" })`, with the same no-store/session/refresh boundary as JSON and revoked component-scoped object URLs. No image bytes are sent through Next's public image optimizer. See [H5 verification and limits](docs/ITINERARIES.md#verification). Test-only FX results are synthetic, and tests never call an external rate provider.

H6 uses uncached public reads on `/itineraries` and `/itineraries/[id]`, with focus/pageshow/visible-interval revalidation and no shared itinerary-data cache. Source reads failing visibility checks remove retained detail/media. Cloning is explicit, requires traveler access and preserves attribution in a fresh private copy. Owner hotel/flight searches display backend selections/results without creating holds. Integrated default links now route to MK's hotel detail and Adham's flight flows with the validated backend-derived context; optional callbacks remain extension points. See [H6 contracts, rendering and verification](docs/PUBLIC_ITINERARIES.md).

Contract tests cover request/error/401/403/refresh boundaries, uncertain responses, return-URL attacks and correspondence with the real backend source. Chromium tests exercise actual rewrite Set-Cookie preservation and browser storage/HttpOnly/path behavior, safe role/guest/temporary-password UX, multi-tab rotation, clearing both cookies, confirmation keyboard behavior and mobile/desktop overflow. A controlled fixture proves Next/browser forwarding; **it does not prove real NestJS or production HTTPS integration**.

H3 adds both booking types, exact policy/payment bodies, stale acceptance, expiry, decline/retry, duplicate clicks, backend reuse after reload, null secrets, processing, required-action and network outcomes, refund states, owner/role denials and mobile layouts. [H7 Phase A](docs/H3_INTEGRATION.md) records the combined suite and checkout/session regression checks after integrating develop through H6. Real Stripe Elements networking, card authentication/3DS and genuine NestJS/webhook settlement are not verified by these fixtures; see [H3 acceptance limits](docs/CHECKOUT.md#verification).

`npm test` temporarily builds with the fixture upstream. Afterward, **run `npm run build` again** to restore the normal localhost:3000 production target before `npm start`. `npm run dev` always reads the normal current configuration. Optional `test:contracts` / `test:browser` select subsets (both still start the isolated servers).

The [final checklist](../docs/M2_FINAL_CHECKLIST.md) records integrated checks separately from controlled tests. External-service checks require privately configured services; the dated acceptance review below records their results and the remaining operator demonstration. Never use the controlled fixture key for a real payment.

The [December 11 acceptance review](../docs/M2_ACCEPTANCE_REVIEW_2026-12-11.md) now records actual Atlas persistence, API-assisted Stripe sandbox settlement/refunds and external FX conversion. Normal hosted card entry did not pass and the complete role/operator demonstration remains incomplete. Earlier feature-test limits above describe controlled tests; they do not negate the separately documented live results or establish successful Elements checkout.

H1 contributes ACC-04/06/10/11/19 and shared GEN-02/03/04/05/13/14/15/16/17 infrastructure. Reusable primitives alone do not complete every later domain form/list/confirmation requirement. Official scope: [project PDF](../docs/requirements/official-giu-project-description.pdf), supplied M2 task brief and issue #50. Framework references: [Next rewrites](https://nextjs.org/docs/app/api-reference/config/next-config-js/rewrites), [App Router installation](https://nextjs.org/docs/app/getting-started/installation), [Web Locks](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).
