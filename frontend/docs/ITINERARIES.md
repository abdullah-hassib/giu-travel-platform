# H5: private itineraries, activities, budgets and FX

Issue [#54](https://github.com/abdullah-hassib/giu-travel-platform/issues/54), ITN-01/03/05/07/08/09/10/12/14/16/18 and shared GEN-02/03/04/05/08. Branch `feature/m2-h5-itineraries` starts at develop `0796d22`, containing merged H1/H2/H4. H3 PR #60 and flight PR #58 remain separate; H5 does not resolve, merge or modify them. No payment, flight, hotel, community or notification implementation is changed. H6 owns public search/detail/cloning.

## Architecture and privacy

`/my/itineraries` provides the ten-row own list, private creation, editor navigation and confirmed parent deletion. `/my/itineraries/[id]` validates ObjectIds before rendering the guarded day editor. The existing `/my` layout supplies the real traveler-only `SessionGuard`; identity-keyed components discard previous-user lists, dialogs, drafts and media when the session changes. NestJS ownership and role checks remain authoritative, including foreign/missing 404s and mandatory-password-change restrictions.

Reuse H1's `api.request`, `useAuth`, UI primitives and black/red/gold styles. No additional dependency, token store, root provider or second API client is introduced. Reads/mutations use no-store and the existing serialized 401 refresh/retry. A 403 never refreshes. Private state is component memory only, never localStorage/sessionStorage, URL content or shared caches.

The official PDF recommends dynamic private rendering, but the current cookie protocol deliberately scopes credentials to `/api`: cookies do not accompany `/my/itineraries` page requests. H5 therefore retains the established guarded client-fetch design, with generic page shells and no private server/RSC fetch or statically cached user content. It does not claim authenticated SSR or silently widen cookie paths. A future SSR design needs a reviewed cookie/forwarding contract.

All child mutations validate the updated owned parent response and then GET the itinerary again. Displayed day numbers, calendar dates, consecutive groups, native summaries and totals come from those reads. H5 does not manufacture dates, optimistically reorder displayed days, extend limits or calculate FX. Reorder buttons submit every current server day ID exactly once. While saving, synchronous locks and pending controls prevent duplicate writes. The sixty-day Add control is disabled at the limit; backend validation remains authoritative.

400/413 validation failures keep form input and show escaped feedback. Conflicts, access/availability failures or uncertain mutations pause editing until an explicit fresh read; no blind network mutation retry is added. Fresh-read failure hides stale editor data and shows recovery. List creation with an uncertain result requires refreshing the list before retrying. Deleting a day explicitly confirms removal of its activities/photos/budgets/transport, and subsequent dates/groups are read again.

## Actual requests and responses

Paths include `/api` here; code passes paths without that prefix to the shared client.

| Endpoint | Exact frontend input / result |
| --- | --- |
| `GET /api/itineraries?page=N` | Own full views in `{data,meta}`, fixed limit 10. No invented search/limit fields. |
| `POST /api/itineraries` | `{title,countryCodes,startDate}`; 201 full private view. |
| `GET /api/itineraries/:id` | Full owned view; owner ID is validated against current identity. |
| `PATCH /api/itineraries/:id` | `{title,countryCodes,startDate,visibility}`; visibility `private | public`. No H6 route is implemented. |
| `DELETE /api/itineraries/:id` | No body; confirmed 204, then own-list refresh. |
| `POST /api/itineraries/:id/days` | `{cityId,notes}`; 201 updated parent. |
| `PATCH /api/itineraries/:id/days/:dayId` | `{cityId,notes}`; 200 parent. Blank notes -> null. |
| `DELETE /api/itineraries/:id/days/:dayId` | 200 parent, including cascades and derived fields. |
| `PATCH /api/itineraries/:id/days/reorder` | `{dayIds:[every current ID exactly once]}`; 200 parent. |
| `POST /api/itineraries/:id/days/:dayId/activities` | `{name,description,time,cost}`; optional fields may be null, cost `{amountMinor,currency}`. 201 parent. |
| `PATCH /api/activities/:id` | Same editable fields; null clears description/time/cost. 200 parent. |
| `DELETE /api/activities/:id` | 200 parent. |
| `POST /api/activities/:id/images` | Multipart `file`, actual File bytes; 201 parent. |
| `GET /api/activities/:id/images/:imageId` | Owned JPG/PNG bytes via the server-provided access-checked URL. |
| `DELETE /api/activities/:id/images/:imageId` | 200 parent. |
| `POST /api/itineraries/:id/days/:dayId/budgets` | `{category,amountMinor,currency}`; 201 parent. |
| `PATCH /api/budgets/:id`, `DELETE /api/budgets/:id` | Editable budget fields / no delete body; 200 parent. |
| `POST /api/itineraries/:id/transport-costs` | `{dayId,fromCityId,toCityId,mode,amountMinor,currency}`; 201 parent. |
| `PATCH /api/transport-costs/:id`, `DELETE /api/transport-costs/:id` | Same editable fields, including moving to an existing itinerary day / no delete body; 200 parent. |
| `GET /api/itineraries/:id/budget-summary` | No currency override/query. Backend uses the owner's saved preferred currency. |

Titles are trimmed and 1–100 Unicode characters, countries nonempty/official/unique, and start dates real `YYYY-MM-DD` (past dates allowed). Cities must belong to itinerary countries; removing a used country is rejected without inventing a cascade. Activity name is required, optional time is local HH:mm. Free-text notes/descriptions can be cleared. Transport mode is nonempty free text; endpoints use official city IDs. The backend does not prescribe a mode enumeration, require transport cities to be in itinerary countries or expose an activity `attractionId` field, so H5 invents none.

Source/Swagger contracts inspected: [itinerary DTOs](../../backend/src/modules/itineraries/dto/itinerary.dto.ts), [view DTOs](../../backend/src/modules/itineraries/dto/itinerary-view.dto.ts), [controllers](../../backend/src/modules/itineraries/itineraries.controller.ts), [image controller](../../backend/src/modules/itineraries/activity-images.controller.ts), [budget DTOs](../../backend/src/modules/budgeting/dto/budget.dto.ts), [budget controller](../../backend/src/modules/budgeting/budgeting.controller.ts), [converted summary DTO](../../backend/src/modules/budgeting/dto/converted-budget-summary.dto.ts), [reference DTOs](../../backend/src/modules/reference-data/reference.dto.ts) and the [official project description](../../docs/requirements/official-giu-project-description.pdf). The repository's official CSV snapshot supplies country/city/currency/attraction identifiers; no independent application lists are hardcoded.

## Selectors and teammate replacement points

Kuwaity's shared CountrySelect/CitySelect/AttractionSelect are absent at this base. `@/components/itineraries/reference-select` is a small documented adapter over `@/lib/itineraries/references`; replace this boundary when reviewed shared components arrive. It follows actual ten-row metadata across pages (bounded to 100), uses `countryCode` for cities and `cityId` for attractions, and validates actual `code`, `city_id`, `country_code`, `attraction_id` fields. Country selection is multiple; day cities are restricted to selected countries; transport city selectors use the global official city endpoint. Empty/failing lists have recovery controls and never become fabricated options. Attraction choice only prefills the editable activity name, because that is what the current activity DTO supports; it does not send a fictional relationship.

H2's `@/components/accounts/currency-select` is reused, with an optional `context="amount"` that changes labels/name/help while preserving profile defaults. Both contexts use the same existing `loadCurrencyCodes` pagination adapter. Amount forms validate membership in returned options; an unavailable/saved currency is not silently substituted. Replace this adapter with Kuwaity's reviewed CurrencySelect without changing money/DTO validation.

## Integer money and summaries

`@/lib/itineraries/money` parses decimal text using BigInt scale arithmetic and converts to Number only after safe-integer validation. It rejects negative values, exponents, excess decimal precision, unknown options and amounts above `Number.MAX_SAFE_INTEGER`. Zero is valid. Currency precision uses Intl's ISO currency metadata; the current official set matches the backend's zero-decimal JPY and two-decimal other currencies. Formatting/edit defaults also use integer/string arithmetic, preserving even the final cent at the maximum safe amount. No floating-point money multiplication/division or browser rate conversion occurs.

Entry categories are `food`, `accommodation`, `in_city_transport`, `activities`; summaries additionally contain `intercity_transport`. Explicit Activities budget entries and individual activity costs both count, as defined by the backend. Native `totalByCurrency`, `byCategory`, `byDay`, and city-group `budgetTotals` are displayed separately without summing different currencies.

The summary endpoint's optional `converted` supplies currency, integer total, category/day breakdowns, `source`, `rateDate`, `fetchedAt`, `stale` and `fallback`. H5 displays these actual fields, including stale/fallback warnings. It does not infer freshness from the browser clock or invent rates. When no preference is saved, link to the existing account page. After mutations/preference changes, discard earlier converted results and refetch. Native amounts/day associations must match the current itinerary snapshot before converted data is displayed; otherwise ask for a fresh editor read.

A conversion 503 leaves the itinerary view's original-currency summary visible, with an explanation and read-only retry. No FX key or external API is exposed or requested by the browser. This preserves mandatory native budgeting even when the external provider is unavailable.

## Photo boundary

Uploads send actual `FormData` File bytes, with no manually supplied multipart Content-Type. Client preflight checks nonempty content signatures (JPG/PNG), up to 5 MB, and the five-photo limit; the backend revalidates everything. Upload/validation/conflict errors do not manufacture persisted images. Deleting metadata/photo refetches the owned parent.

Owner-image URLs are accepted only when they match the parsed activity/image identity and exact `/api/activities/:id/images/:imageId` form. `api.request<Blob>(path,{responseType:"blob"})` adds binary decoding to the existing transport, preserving no-store, credential serialization and at most one protected 401 refresh/retry; 403 still never refreshes. Accepted image bytes become component-scoped object URLs that are revoked on unmount/removal/identity change. No public Next image optimization/cache, third-party image URL, static media bucket, localStorage or persistent blob cache is used. Failed reads provide retry.

## Verification

On December 8, 2026, Node 24.21.0: `npm ci` passed with zero reported vulnerabilities (the inherited ESLint 9 deprecation notice remains). Lint with zero warnings, strict typecheck and the normal production build passed. All **105 controlled checks (31 contract, 74 Chromium)** passed: 29 H5 checks plus all 76 H1/H2/H4 checks. Reviewed synthetic editor/dialog screenshots at 320/768px. Early runs exposed an invalid test account-switch setup and a loading-role selector mismatch; both were corrected before the final full suite. The normal localhost:3000 rewrite was restored after fixture tests.

Controlled tests execute a real production-built Next app against isolated synthetic HTTP/session/itinerary/FX/media fixtures on 3101/4310. Fixture reference responses read the repository's official CSVs; all authoring data and FX parity values are synthetic and confined to tests. Actual multipart bytes and image decoding are exercised, but no real media store or NestJS transaction is run.

Coverage includes private creation/list/edit/delete, ten-row pagination, ordered days/reorder and derived groups/dates, the sixty-day cap, activity optional-field clearing, spoofed/oversized/actual photo upload/delete and five-photo cap, budget precision/zero/edit/delete, transport creation/movement/deletion, original/converted totals, stale/fallback/503 behavior, official reference pagination/failure/empty recovery, 401/403/404/409, cross-tab identity draft isolation and responsive layouts. The complete journey creates an itinerary, adds three days, reorders, chooses an official attraction, records JPY activity cost, uploads a real PNG, adds an EGP budget and EUR transport, reads the synthetic backend conversion, then reloads and checks persistence.

These tests do not prove real NestJS/Atlas ownership/concurrency, filesystem media cleanup, live FXRatesAPI access/cache/fallback, production HTTPS or deployment readiness. No private environment contents, shared database writes or external FX/Stripe requests are used. Historical M1 tests are not H5 browser acceptance evidence. Real integration requires a designated running backend and explicit approval for its data/credentials. `npm test` uses the isolated production rewrite temporarily; rebuild normally afterward to restore localhost:3000 before `npm start`.
