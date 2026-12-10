# M2 hotel demo — use integrated develop

Run both the frontend and backend from the latest `develop`. The M1 release backend is missing the new MK read endpoints.

## Test-mode payments (no real money)

1. Use a Stripe sandbox/test account. Privately set `STRIPE_SECRET_KEY=sk_test_…` in `backend/.env`.
2. Run `stripe login` locally if needed, then keep the listener running:
   ```sh
   stripe listen --all-snapshot --forward-to http://localhost:3000/api/payments/webhook
   ```
   Copy the listener's signing secret into `STRIPE_WEBHOOK_SECRET=whsec_…` in `backend/.env`. Do not commit or share either secret.
3. In `frontend/.env.local`, add `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_…` from the same test account and `API_PROXY_ORIGIN=http://localhost:3000`.
4. Restart the backend and rebuild/restart the frontend after changing the variables. Keep the Stripe listener open. Run `npm ci` in each directory if dependencies are missing, then `npm run start:dev` in backend and `npm run dev` in frontend.
5. Sign in as the demo traveler. Search for a future hotel stay, choose available rooms, hold them and enter checkout. Accept the server policy and pay using Stripe's test card `4242 4242 4242 4242`, any future expiry and any three-digit CVC. Wait for webhook settlement and check that the booking is **Confirmed** with a reference. Never use real card details or live keys.

## Historical review (synthetic demo data, no Stripe payment)

Use a dedicated replica-set MongoDB database named `giu_demo` (or `giu_demo_<suffix>`), containing only demo data. Set its connection URI privately in backend/.env; ensure the backend and seed use the same database. Create an active demo traveler, an active hotel moderator assigned to an active hotel, and at least one active room before seeding. Complete any required password change.

Append these values privately to backend/.env:

```dotenv
DEMO_SEED_CONFIRM=synthetic-demo-only
DEMO_TRAVELER_EMAIL=<your demo traveler's email>
DEMO_MODERATOR_EMAIL=<your demo hotel moderator's email>
```

From backend/ (Node 24):

```sh
node --env-file=.env -r ts-node/register src/scripts/seed-demo-hotel-review.ts
```

The script creates a labeled synthetic completed booking from four to two days ago, its visible five-star review, and updates hotel ratings atomically. It does not create a payment, charge, or refund. Repeating it before the reply does not duplicate records. After the reply, use a fresh demo traveler/hotel if you need another unanswered review; the script will not erase an existing reply. It refuses other DB names and production mode.

- Traveler: My workspace → My hotel stays → Past, select the demo booking, see its review.
- Moderator: My workspace → Reviews, find the “Demo review” and reply.
- Visitor: open the hotel detail page and see the reply publicly.

Use a separate future booking for the real Stripe test-mode payment journey. Do not present the seeded historical stay as evidence of successful Stripe settlement.
