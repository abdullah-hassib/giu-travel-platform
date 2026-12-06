# H1 verification record

December 6, 2026, Africa/Cairo. Scope: [issue #50](https://github.com/abdullah-hassib/giu-travel-platform/issues/50), from latest develop `37b32b2`, branch `feature/m2-h1-frontend-foundation`. See [setup and contracts](../README.md).

## Completed checks

Environment: Windows, Node **24.21.0**, npm **11.19.0**, Next.js **16.5.0**, React **19.3.1**, Playwright **1.65.2**, Chromium **159.0.8154.6**.

| Command / check | Actual result |
| --- | --- |
| `npm install` | Lockfile generated; frontend dependencies only. |
| Fresh `npm ci` with final lockfile | Passed; 359 packages installed, 360 audited, zero reported vulnerabilities. |
| `npm run lint` | Passed with `--max-warnings=0`. |
| `npm run typecheck` | `next typegen` and strict `tsc --noEmit` passed. |
| `npm test` | **30 passed** after the editorial/independent-login layout revision: 13 transport/contract checks and 17 Chromium checks, no retries. Complete run exited 0 in 22.9 seconds. |
| `npm run build` after tests | Passed, restoring the normal `http://localhost:3000` rewrite. All H1 shells built successfully. |
| Visual review | Responsive/overflow checks passed at 320, 390, 768 and 1440 pixels. Inspected redesigned public/login screenshots, including phone/tablet/desktop views; keyboard skip-link and reduced-motion checks passed. |

Npm reports the upstream ESLint 9 deprecation notice. Version 9.39.5 is used to satisfy all current Next configuration plugin peer ranges; ESLint 10 was evaluated and removed because several plugins do not declare support. No force/legacy-peer-deps setting is required. The actual final lint command has no warnings. Dependency audit is a point-in-time result, not a security guarantee.

## What the passing tests demonstrate

The tests use a real production Next server on **localhost:3101**, externally rewriting to a controlled Node HTTP contract server at **127.0.0.1:4310**. Both servers are test-owned, reject port reuse and stop with the test runner. The fixture implements the inspected Nest cookie paths/flags, response envelopes, role codes and consumed-refresh family revocation. It is not an alternative application backend.

- Both login **Set-Cookie** headers survive the external rewrite and become HttpOnly, SameSite=Strict, Path=/api browser cookies; no-store survives forwarding.
- The browser sends both cookies on `/api/auth/me`; an actual `/admin` document request does **not** contain them. `document.cookie` cannot see them, and localStorage/sessionStorage remain empty.
- Guests cannot render the private identity/shell. Safe return path/query/hash survives sign-in; external, encoded and loop destinations are rejected.
- All four actual backend roles land on their own shells. A traveler cannot render administrator navigation, and an unknown role fails closed. A temporary-password session stays on its restricted notice.
- Invalid login, suspended and locked accounts show errors. Missing/invalid inputs show adjacent field messages, and the password input clears after submission.
- Multiple protected requests across two tabs produce **one refresh with maximum concurrency one**, then use the updated cookies successfully. No application token reader/store participates.
- 401 allows at most one refresh and one original-request retry. 403, login failure, refresh failure and public calls cannot trigger recursive refresh. Lost/5xx refresh responses stop automatic rotation; browsers without cross-tab locks do not auto-refresh.
- Successful logout clears both cookies and invalidates another tab's UX identity. The shared dialog supports safe initial focus, Escape cancellation and returning focus to its trigger.
- A failed identity service displays retry/sign-in recovery instead of private content or a fabricated guest/success response. API errors handle string/list messages, network failures, HTML proxy errors, JSON and 204.

Early runs identified and corrected a competing logout redirect. Test corrections scoped the error alert away from Next's route announcer and removed an unrelated navigation-during-refresh race from the role-denial setup. The reported result is the final full passing run, not those earlier failures.

The user-requested visual revisions replace the original green theme with black/red/gold tokens and finite decorative animations. The current public layout uses a full-width landscape hero and editorial journey section, with an independent full-screen sign-in layout. Tests verify the public header/footer are absent on login and preserve all auth/refresh behavior. No backend or authentication API changes occurred. Higgsfield was discovered as installed but offered no generation tools in this session; browser and native-browser access attempts failed. The user explicitly chose to wait for Higgsfield access. Existing local illustrations remain temporary artwork; no Higgsfield generation, service charge or new asset integration is claimed.

## Explicitly unverified / later scope

- **No real NestJS/Atlas login/session/refresh/logout smoke was performed.** It requires an available running backend and explicit user approval; H1 used controlled tests as requested. No private backend environment file or real credentials were read, used or changed.
- Production HTTPS, real Secure-cookie delivery behind the team's deployment proxy and browser behavior outside tested Chromium remain unverified.
- Private shells use client identity fetching and safe UX guards. They are not authenticated SSR, provider-assignment checks or a replacement for NestJS authorization. Future server-rendered private data needs an agreed secure forwarding/cache design.
- Protected API calls are deliberately serialized for H1. Unsupported Web Locks contexts require re-login instead of unsafe automatic refresh. Navigation/process interruption during a rotating request can still require fresh sign-in.
- The password-change destination is a restricted notice, not a completed form. No registration/profile, checkout, admin CRUD, itinerary, reference selector, flight/hotel/community or notification feature UI is included.
- Backend source/dependencies, main and M1 release tags are unchanged. Existing backend regression results were not rerun or relabelled as new H1 evidence.
- No frontend GitHub Actions success or real full-stack completion is claimed by this local verification record. Review and merge remain separate from opening this PR.
