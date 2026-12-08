# Notifications and Audit Verification

## Automated checks completed on the feature branch

- [x] Frontend lint passed.
- [x] Frontend typecheck passed.
- [x] Frontend production build passed and includes `/notifications` and `/admin/audit`.
- [x] Contract suite passed: 53 tests.
- [x] Fixture-based browser suite passed: 116 tests, including notification and audit UI tests using mocked API responses.
- [x] The local frontend served `/admin/audit` with HTTP 200. Session verification could not complete because the backend was unreachable.
- [ ] Live session and backend API check: pending. Requests to `localhost:3000` returned `ECONNREFUSED`.
- [ ] Live notification and audit event check: pending. The ZIP has only `backend/.env.example`, with no configured development database.

Next.js printed package-lock location warnings during build and browser tests; all listed checks still passed.

## Manual checks after approved backend access is available

Use team-approved test accounts and data. Do not record passwords, connection strings, or personal data in this sheet.

- [ ] Sign in as an administrator and open `/admin/audit`.
- [ ] Confirm real audit rows show the action, actor, UTC time, target, committed outcome, and delivery status separately.
- [ ] Apply an action filter, actor ID filter, and inclusive UTC date range; confirm results update.
- [ ] Confirm real results paginate ten records at a time and handle empty results.
- [ ] Sign in as an eligible user and check the notification bell, unread count, recent preview, and `/notifications` list.
- [ ] Mark a real notification as read; confirm the unread count updates.
- [ ] Confirm a supported resource link opens its internal page and an unsupported or unavailable resource shows “Details unavailable.”
- [ ] Trigger one approved test event; confirm the intended recipient sees the notification and the related admin action appears in audit history.
- [ ] Record any failures or unavailable checks here. Do not use fabricated notifications or claim live verification unless it was performed.

## Environment

- Frontend: `http://localhost:3001`
- Backend expected by the frontend: `http://localhost:3000`
- Development database configuration: request the approved setup from the project team.