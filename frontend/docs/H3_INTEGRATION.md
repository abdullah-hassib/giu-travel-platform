# H7 Phase A: H3 conflict resolution

Issue [#56](https://github.com/abdullah-hassib/giu-travel-platform/issues/56), prerequisite to the December 11, 2026 Milestone 2 release. Work stays on `feature/m2-h3-checkout`, updating [PR #60](https://github.com/abdullah-hassib/giu-travel-platform/pull/60). Develop `5341619` includes merged H1/H2/H4/H5/H6; H3 starts at `f430e48`. Merging develop into this feature branch does not merge PR #60 into develop or change main/M1 release tags.

## Resolution and preserved contracts

- Package manifest/lockfile combine official Stripe SDKs with H2's phone/email validators, retaining the resolved versions. Clean `npm ci` validates the resulting lockfile.
- Shared CSS retains all develop account/admin/itinerary/public styles plus H3's independently scoped checkout styles, including complete media-query boundaries.
- The single fixture server dispatches checkout, administration and itinerary handlers alongside H2 account/session endpoints. Test-only checkout state and Stripe script remain isolated from application code.
- README combines all shared extension imports; AI_PROMPTS preserves both histories with separate dated records. Earlier test counts remain historical, distinguished from this combined run.
- The shared API client matches develop: JSON/FormData and blob decoding use the same cookie/no-store boundary; 204 is handled before decoding. Password credential-check 401 can opt out of refresh, ordinary protected 401 has at most one serialized refresh/retry, public requests never refresh and 403 never refreshes. No second transport/provider is introduced.

Checkout still accepts only a build-time `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` beginning `pk_test_`. Missing/live/secret-prefixed values block payment initialization. Client secrets exist only in transient component/official Elements memory, never logs, browser storage, application URLs or React keys. The component is keyed by session identity, booking type and booking ID; password-change/session revocation unmounts it. H3 requires backend payment `succeeded`, fulfillment `confirmed` and a Confirmed/Completed booking before showing confirmation. Read-only polling is bounded, mutations are explicit and held behind synchronous locks, and stale policy/hold/amount checks remain in place.

## Validation

On December 8, 2026, Node 24.21.0: clean `npm ci` passed (364 packages installed, 365 audited, zero reported vulnerabilities); lint with zero warnings, strict typecheck and normal production build passed. The complete combined `npm test` passed **158 checks (45 contract, 113 Chromium)**: 129 develop checks, 27 original H3 checks and two new integration regressions. The first run exposed a new test's incorrect counter baseline; fixture expiry resets counters, so the corrected test reads its baseline after expiry. The subsequent complete run passed all cases. The inherited ESLint 9 deprecation and NO_COLOR/FORCE_COLOR notices remain; no frontend CI result is claimed.

The added browser regressions expire access after checkout loads, proving one refresh and one policy/payment creation, and change the H2 password in a second tab, proving 204 revocation removes payment UI and subsequent login requires fresh consent. Checkout responsive coverage includes 320, 375, 768 and 1440 pixels; rendered synthetic 375px/1440px screenshots were inspected. Existing tests cover accounts, forced changes, administration, private/public itinerary images, cloning, derived searches, checkout/refunds and session behavior. `git diff --check` passed, and develop was fetched again and remained `5341619` before committing.

The browser harness builds a real Next app against synthetic local HTTP/session/inventory fixtures with a test-only Stripe script boundary. It does not start NestJS, access Atlas, deliver signed webhooks, exercise real Stripe-hosted Elements/3DS or establish production HTTPS acceptance. No private .env file was read, and no real account, booking, payment, refund or FX operation was performed. Backend files are unchanged, so backend regression execution is not claimed. The final normal production build restored the localhost:3000 API upstream; normal client/server route output was checked for the synthetic fixture publishable key and contained none.

## Gate before H7 Phase B

PR #60 must be reviewed and merged into develop before creating `feature/m2-h7-integration` from a fresh develop. Do not auto-merge this PR, draft flight PR #58 or unreviewed teammate branches. This Phase A branch is not a submission-ready release baseline.

Phase B still needs reviewed MK/Adham/Omar/Kuwaity contributions, actual booking-hold callers for `checkoutPath`, verified details/cancellation/refund routes, moderator/community/audit/notification integration and the full role journeys in issue #56. H6's typed hotel/flight handoffs and official-API-backed selectors remain intact pending those reviewed modules. Genuine NestJS/Atlas and Stripe test-mode browser acceptance requires available private runtime configuration and explicit authorization; historical M1 live tests are not H3 browser acceptance evidence.
