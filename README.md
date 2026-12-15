# GIU Travel Planning and Booking Platform

Milestone 1 backend deadline: November 20, 2026. Milestone 2 frontend deadline: December 11, 2026.

The NestJS/TypeScript backend integrates authentication/users/administration, flight and hotel search/inventory/bookings, policy acceptance/payments/refunds, itineraries/budgets/FX, reviews/blog/community, server media, notifications/audit and official references. Mandatory backend features in the reviewed scope are implemented, including flight roster/CSV, private e-ticket PDFs, airline logos and hotel profile/photo audit events. Real Stripe test-mode payments, signed webhooks, decline/retry, refunds and unpaid expiry were verified on November 19 using disposable local databases. The user's running readiness and Swagger endpoints also returned 200.

At M1, typecheck, build and lint passed, with 209 unit tests and 660 HTTP/database tests across 27 suites. The integrated M2 backend now passes 209 unit and 666 HTTP/database tests across 28 suites. The complete application publishes all 110 mandatory API method/path pairs from the official PDF plus the approved review-reply bonus route. The 104 mandatory workbook statements were cross-checked read-only; frontend UI acceptance and the remaining bonuses stay separate.

Start with [backend setup](backend/README.md), [current handoff](backend/docs/M1_BACKEND_HANDOFF.md), [requirement review](backend/docs/M1_REQUIREMENT_REVIEW.md), [Milestone 1 submission checklist](backend/docs/M1_SUBMISSION_CHECKLIST.md) and [reference setup](backend/docs/REFERENCE_DATA.md). The official PDF/workbook define requirements; historical unchecked boxes in the supplied implementation guide describe its November 15 audit. Material assistance is disclosed in the [curated chronological AI_PROMPTS.txt](AI_PROMPTS.txt), not a raw export of ChatGPT/Codex conversations. Earlier detailed entries remain in Git history; team attribution should be reviewed before submission.

Use tested feature branches and reviewed merges into develop. Keep private .env files and credentials out of Git. The Milestone 1 release excludes frontend work and deployment bonuses.

## Milestone 2 integrated application

The five primary M2 workstreams are integrated on `develop`: accounts, administration, itineraries and shared checkout (Hassib), flight workflows (Adham), notifications and audit history (Omar), hotels/blog/moderation (MK), and official reference controls (Kuwaity). Use the **same integrated commit** for both applications; the M1 backend does not contain all new read endpoints.

**Additional team collaboration:** [Norhan](https://github.com/norhannabeih) contributed to authentication, [Yasmeen](https://github.com/yasmeenahmedd) to hotels, and [Habiba Abdelgawad](https://github.com/HabibaAdbelgawad) to flights. These acknowledgments complement the primary workstream assignments; see [team contributions](docs/TEAM_CONTRIBUTIONS.md).

The [December 11 acceptance review](docs/M2_ACCEPTANCE_REVIEW_2026-12-11.md) records actual Atlas, Stripe sandbox and FX results separately from controlled tests. Its recommendation is **NOT READY**: API-assisted payments/refunds passed, but normal hosted-card checkout and the complete operator demonstration still require acceptance. PR #68 remains draft and unmerged.

### Quick start (Windows PowerShell; Node 24)

1. From the repository root, open a terminal in `backend/`, run `npm ci`, copy `.env.example` to `.env` only if no private file exists, and configure your private replica-set MongoDB URI. See [backend setup](backend/README.md) for admin bootstrap and official reference seed instructions.
2. Start the backend: `npm run start:dev`. Verify [readiness](http://localhost:3000/api/health/ready) and [Swagger](http://localhost:3000/api/docs).
3. In another terminal in `frontend/`, run `npm ci` then `npm run dev`. Open [the application](http://localhost:3001).
4. For test-mode payments and the synthetic historical review, follow [M2 demo setup](frontend/docs/M2_DEMO_SETUP.md). Do not commit private keys or actual credentials.
5. Use the [final checklist](docs/M2_FINAL_CHECKLIST.md) to verify the four roles and release gates. The [frontend README](frontend/README.md) documents the integrated API and test commands.

Backend and frontend CI run locked dependencies, lint, strict typechecks, builds and regression tests. Frontend browser tests use controlled HTTP fixtures; backend HTTP/database tests use isolated local MongoDB. Neither substitutes for genuine Stripe sandbox settlement or a shared Atlas demonstration. Cloud deployment is optional and is not claimed.

The approved optional [HTL-26 hotel review reply](backend/docs/HOTEL_REVIEW_REPLIES.md) remains included. No live credentials are supplied.

## Milestone release packages

The historical M1 release is retained by the `m1-backend-submission-2026-11-20` tag. Its original package is preserved independently of M2. After final M2 acceptance, release the verified `develop` via a PR to `main` (stable). The [Milestone 2 package workflow](.github/workflows/m2-submission-package.yml) can archive an exact `develop` or `main` commit, with checksum and release manifest. Verify its GitHub Actions result before using that package. A ZIP does not include `.git` history: include the GitHub repository/commit link for contribution evidence. The [M2 final checklist](docs/M2_FINAL_CHECKLIST.md) covers the remaining operator demo, private runtime and GIU portal upload; the official project PDF does not specify a universal upload method.
