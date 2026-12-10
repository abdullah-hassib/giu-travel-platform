# Milestone 2 — final integration and demonstration checklist

Deadline: December 11, 2026. Scope: integrated backend and Next.js frontend, all five team areas, mandatory workflows and approved HTL-26 moderator reply. The official workbook remains authoritative; the [project PDF](requirements/official-giu-project-description.pdf) is committed. This checklist is not a new independent certification of every individual requirement.

## Integrated source

- Hassib: accounts, administration, private/public itineraries, linked searches, budgets/FX, shared payment/cancellation UI.
- Adham: flight search, seat selection/holds, checkout, owned flight bookings, PDF tickets; assigned flight operations and roster.
- Omar: in-app notifications and administrative audit history.
- MK: hotels, multi-room reservation, review and reply, hotel operations, community/blog and report moderation.
- Kuwaity: official country/city/airport/attraction/currency adapters and reusable selectors.
- Final integration: admin hotel and airline creation (official location and logo), itinerary-to-hotel handoff, removal of redundant disabled navigation, automated frontend CI and M2 packaging.

Use one exact source commit for both backend and frontend. All development goes through develop, not directly into main.

## Reproduce verification

Node 24. Run `npm ci` separately in backend and frontend. Use a checkout without private .env files for tests; the backend database tests start disposable local replica sets, and the frontend fixture servers never use shared Atlas or real Stripe.

Backend commands (working directory backend):
```sh
npm run typecheck
npm run lint
npm run build
npm test
npm run seed:reference
npm run test:e2e
```
Frontend commands (working directory frontend):
```sh
npx playwright install chromium
npm run lint
npm run typecheck
npm test
npm run build
```
The final build is necessary to restore the ordinary backend proxy after the controlled test build.

Latest backend verification on Node 24.22.3: 18/18 unit suites (209 tests); 28/28 HTTP/database suites (666 tests); lint, strict typecheck and build pass. Reference CSV validation: 8 countries, 8 cities, 8 airports, 8 attractions, 7 currencies. Local environment used disposable MongoDB 7.0.24; CI uses the configured MongoDB 8.2.7. Real Next.js → NestJS → disposable local MongoDB browser smoke: successful guest registration, traveler login, profile currency update, role guard denial, administrator login, hotel creation with official country/city and airline creation with uploaded PNG, both moderator provisions, first-login password changes and assigned profiles. Swagger returned 116 paths. No external services or real credentials used. Earlier full integrated frontend baseline `009a87e` passed 191 tests; final frontend CI verifies the new regressions as well. During final reruns, the pre-existing reload/cookie test intermittently captured an interrupted identity request; the assertion now waits for a completed 200 identity response and still requires both named cookies on API requests and their absence from page requests.

## Operator acceptance for the demonstration

Use a designated demo database and privately configured Stripe test account, not a production or personal-data database. [Backend setup](../backend/README.md) and [M2 hotel/Stripe demo](../frontend/docs/M2_DEMO_SETUP.md) explain environment and seeding. Run the backend on localhost:3000 and frontend on localhost:3001. Do not commit .env, credentials or generated data.

- [ ] Ready endpoint and Swagger both reachable; official reference data seeded and selectable.
- [ ] Administrator: login; create hotel and airline; assign one moderator each; inspect searchable account list, provider status and bookings; review report queue and audit events.
- [ ] Airline moderator: forced password change on first login; assigned profile/logo, baggage and cancellation policies, scheduled flight/cabins, roster CSV.
- [ ] Hotel moderator: forced password change, assigned hotel, photos, rules, rooms and calendar, reservations, visible review and moderator reply.
- [ ] Traveler: register with consent, login, profile/preferred currency, public browse (guest), select flight or hotel hold, accept real policy, complete Stripe test-mode checkout and await signed webhook; inspect Confirmed booking, flight e-ticket, reservation/cancellation/refund, notifications.
- [ ] Traveler: create itinerary and days with official cities/attractions, activities, budget and FX, derived hotel/flight search, share publicly, clone under another traveler.
- [ ] Traveler/community: draft, publish, edit, like, comment, report; admin hide reported content; check public views and moderation.
- [ ] Test logout and protected links; check narrow mobile viewport; confirm no real money or live payment keys used.
- [ ] Team reviews AI_PROMPTS.txt and GitHub attribution, confirms demo readiness and actual shared Atlas/Stripe/FX services.
- [ ] Release PR develop → main after acceptance, check CI, package exact release commit, submit according to the instructor/portal directions. Provide GitHub link for history; ZIP is source only.

Local browser fixtures and local replica-set tests are strong regression evidence but not current shared-service acceptance. The prior genuine M1 Stripe sandbox evidence is historical; do not represent it as a new M2 payment verification. Optional cloud deployment is not included. The package workflow does not upload anything to GIU.
