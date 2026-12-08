# H6 — Public discovery, sharing, cloning and itinerary booking search

Issue [#55](https://github.com/abdullah-hassib/giu-travel-platform/issues/55), ITN-20/21/25/26 and ACC-10/11. Branch `feature/m2-h6-public-itineraries` starts at develop `f85404c`, with merged H1/H2/H4/H5. H3 PR #60 and Adham flight PR #58 are not copied, overwritten or merged. No backend, payment, hotel or flight implementation is changed, and no additional dependency is introduced.

## Public browsing and DTO separation

The main navigation links guests to `/itineraries`. `GET /api/itineraries/public/search` accepts only `page`, literal `search`, `countryCode`, `cityId`, `minDays`, `maxDays`. Ten-row backend pagination is retained. Duration is a whole-number inclusive range from 0 to 60, with min <= max. Search/filter submission resets the page; malformed filters retain the previous valid search and show validation. Country/city options reuse the existing official paginated reference adapter, including country scoping, empty/failure states and no invented locations.

`/itineraries/[id]` validates its ObjectId and calls only `GET /api/itineraries/public/:id` for content. It displays declared author name, countries, server-ordered days/dates/cities, activities/time/original costs/images, transport/budget entries, consecutive groups and native summaries. Public pages never read the owned itinerary or preferred-currency summary endpoints. Root H1 session identity fetching is independent and does not gate public content.

`parsePublicItinerary`/`parsePublicPage` reuse an internal shape parser while enforcing public visibility, the public author `{id,name}` projection and matching itinerary/activity/image identity. Unknown account fields are discarded and ownerId is omitted from the public client view. The actual backend supplies authors on public list/detail responses; absent/mismatched authors fail safely. H5's `parseItinerary(value,currentOwnerId)` still rejects foreign owners and owner-image namespace mismatches. Optional `clonedFrom` is positively projected for attribution in both contexts.

Public images must match `/api/itineraries/public/:itineraryId/activities/:activityId/images/:imageId`, never the protected owner path. The shared H5 image renderer reads through `api.request` with `access:"public"`, binary mode and no-store. It does not refresh an auth session for public media failures. Owner images retain `access:"session"` and their existing authorization/refresh boundary. Blob URLs are component-scoped/revoked, with no public image optimizer or persistent blob cache. A failed public visibility read removes the displayed content and images.

## Rendering and revalidation — official PDF Section 9

The [official project description](../../docs/requirements/official-giu-project-description.pdf) recommends dynamic search and carefully chosen public-detail rendering. H6 deliberately uses generic Next page shells with uncached client data, rather than ISR-caching content that can be made private or hidden. Parameterized detail shells render on demand, but public itinerary content is fetched after hydration through the established API client. This is not public-content SSR/ISR, and no SEO-complete server rendering is claimed.

Each public mount/filter/page change reads the API with no-store. Focus, pageshow and visibility restoration trigger revalidation; a visible-page check also runs every 20 seconds. Pagehide invalidates the current resource. During revalidation, older content is hidden; 403/404/network/unavailable responses produce recovery/unavailable states instead of falling back to an older itinerary. Share and clone actions additionally perform a fresh public-source read. There is no shared server/RSC cache of public or private itinerary data.

Visibility is checked on the next server read; without a server-push channel an already-open viewer can retain its previously fetched public snapshot until that revalidation. Already downloaded public content cannot be retracted. This design does not promise instantaneous remote invalidation, and tests verify removal after an uncached reload/focus check. Do not add an indefinite client cache or ISR snapshot without a reviewed invalidation policy.

Authentication remains H1's client-session strategy. HttpOnly `Path=/api` credentials do not accompany ordinary Next page requests, so H6 does not claim page SSR can identify the logged-in owner. Protected editor/search data stays behind the existing traveler `SessionGuard` and browser transport; backend ownership is authoritative. The wider project's eventual blog/search rendering choices remain with their owners, rather than being declared complete by these shells.

## Sharing and cloning

H5's metadata form is reused. It now sends changed fields only, so changing visibility alone performs `PATCH /api/itineraries/:id` with exactly `{visibility:"public"|"private"}`. Owner-only reads/actions remain guarded after publishing. Public owners get a link from their existing private editor to the real public detail route; no second editor is created.

The public share action rechecks the source and copies only `window.location.origin + /itineraries/:id`, discarding arbitrary query/hash/return data. Clipboard denial offers a read-only manually selectable canonical link. Tests capture clipboard writes in an isolated stub and never read a user's system clipboard.

Guests clicking Clone go through the existing `loginUrl` safe-return helper to `/login?returnTo=/itineraries/:id`. Login does not trigger cloning: a second explicit click is required. Staff-only or mandatory-password-change sessions cannot clone. Authenticated travelers perform a fresh public-source read and then `POST /api/itineraries/:id/clone` without invented fields. A synchronous lock and completed flag prevent duplicate clicks. The returned view must belong to the current actor, be private, have a new parent ID, and preserve `clonedFrom` source/author identity before navigation to `/my/itineraries/:newId`.

Attribution is displayed in the existing private editor. A session change during the operation aborts continuation/navigation where detected. Lost/malformed/server-failure clone results ask the traveler to inspect My itineraries before retrying; there is no blind network write retry. 401 uses the shared protected refresh contract once; 403 does not refresh. Missing or newly unavailable sources are re-read publicly and removed. Backend clone/media-copy independence remains authoritative; controlled tests verify separate IDs/content and independent subsequent edits.

## Owner hotel search — ITN-25

Only the private editor mounts `ItineraryBookingSearch`. It is keyed by itinerary revision, so editing/reordering/deleting days or metadata discards the prior selections/results and aborts stale reads. A hotel search explicitly sends `GET /api/itineraries/:id/hotels` with an existing chosen group dayId, guests (1–100), rooms (1–20), page, optional `minPriceMinor`, `maxPriceMinor`, `minRating` (1–5), `sortBy:price|rating`, and `order:asc|desc`.

The group selector uses actual day IDs/group metadata from H5. It never submits cityId, countryCode, checkIn or checkOut overrides. Displayed city, first-day/day-count context and inclusive/exclusive stay dates come from `selection:{cityId,firstDayNumber,dayCount,checkIn,checkOut}`. Results are validated public hotel projections: names/addresses/location, star/average rating, rating count, free room count and cheapest qualifying per-night USD cents. No stay total or availability hold is manufactured. The backend supplies global ten-row pagination and applies actual hotel inventory rules.

## Owner flight search — ITN-26

`GET /api/itineraries/:id/flights` requires `originAirportCode`, selected using the existing reference adapter extended to `/api/airports` and official `iata_code` identifiers. No independent airport list is hardcoded. Supported controls are total passengers (including children/infants), children, infants, optional real cabin category, `roundTrip`, optional departure/return date overrides, USD price range, `sortBy:price|duration|departureTime`, `order`, outbound `page` and independent `returnPage`. The counts require at least one adult and infants <= adults; prices reuse H5's integer minor-unit conversion. An explicit return date enables return search even if roundTrip is false.

Blank dates are omitted, leaving the backend to derive itinerary start/last-day defaults and first-city destination airports. The UI never invents an arrival airport or date. An empty itinerary still sends a valid origin search and displays the actual backend validation error. Unknown refs, invalid dates/passengers, unavailable services, 401/403/404 and empty legs have explicit recovery states.

Results validate `selection:{cityId,destinationAirportCodes,departureDate,returnDate}`, `criteria` and separately paginated outbound/inbound pages. Selection and criteria must agree; origin/passengers/page/date overrides must match the submitted request. Airport-local timestamps/time zones, airline/flight identifiers, status, duration (including fractional minutes), cabin unit/party prices, available seats and baggage allowances are displayed as returned. No client fare/airport/date calculation or booking confirmation is added. Search prices precede optional extra baggage; a result does not reserve seats.

Source/Swagger contracts: [public/clone controllers](../../backend/src/modules/itineraries/itineraries.controller.ts), [public pipeline/clone implementation](../../backend/src/modules/itineraries/itineraries.service.ts), [hotel controller/selection](../../backend/src/modules/itineraries/itinerary-hotels.controller.ts), [hotel query](../../backend/src/modules/hotels/dto/hotel.dto.ts), [flight controller/selection](../../backend/src/modules/itineraries/itinerary-flights.controller.ts), [flight query](../../backend/src/modules/flights/dto/flight-search.dto.ts), [flight result DTO](../../backend/src/modules/flights/dto/flight-search-view.dto.ts) and [reference contracts](../../backend/src/modules/reference-data/reference.dto.ts).

## Teammate handoff and stable imports

There are no merged hotel/flight frontend routes in this base. H6 displays real API search results itself and does not invent `/hotels` or `/flights` booking destinations, copy draft Adham logic, create holds, collect passengers or implement checkout. MK/Adham booking-page wiring remains pending their reviewed modules.

`@/components/itineraries/booking-search` exports `ItineraryBookingSearch({itinerary,onHotelSelect?,onFlightSelect?})`. A reviewed owner callback can enable selection buttons without replacing the search or deriving dates again. No selection button/link is rendered when that callback is absent. `@/lib/itineraries/search-contracts` exports:

- `HotelHandoff`: owned itineraryId, submitted request, authoritative HotelSelection and the validated hotel row.
- `FlightHandoff`: owned itineraryId, submitted request, authoritative FlightSelection/criteria, leg (`outbound|inbound`) and validated flight row.

Teammate adapters should use their actual reviewed route/query contract and revalidate price/availability when creating a hold. No route is implied by these data types. Shared `CityGroups`/`DayHeading`, H5 money and native totals, reference selectors, session/UI/error/pagination components remain canonical. The H6 public parser must not be substituted for H5's owner parser.

## Verification

On Node 24.21.0, npm ci completed with zero reported vulnerabilities, and lint, strict typecheck and the production build passed. The complete controlled suite passed all 129 checks (38 contract, 91 Chromium): 24 new H6 checks plus 105 existing regressions. Synthetic public-detail screenshots were inspected at 320px and 1440px. Tests use production-built Next on localhost:3101 with isolated synthetic HTTP/session/itinerary/media/search fixtures on 127.0.0.1:4310. Official airport/country/city identifiers come from repository CSVs, while hotel/flight rows and capacities are explicitly synthetic test data. The application contains no fixture-result branch or fabricated itinerary/booking content.

Controlled coverage includes guest filters/ten-row pagination, public author/content/images, private/hidden/missing exclusions, focus invalidation, exact owner visibility changes, safe guest login before explicit cloning, duplicate-click/private attributed independent clones, canonical share/clipboard denial, clone failures, group-derived hotel dates/prices/availability/pagination, origin/destination/round-trip/date/passenger/cabin flight context and independent leg pages, no-days validation, access errors, unavailable references/services, responsive screens and H5 regressions.

Real NestJS/Atlas public/ownership/concurrency enforcement, media-copy lifecycle, live inventory availability, time-zone database behavior and production HTTPS are not proven by these synthetic tests. No private .env content, shared database write, real booking/payment, Stripe or external FX operation was used. The final normal build restored the localhost:3000 API upstream after fixture tests. PR review and future teammate route integration remain required; do not merge automatically.
