# MK: hotels, community and moderation (M2 frontend)

Frontend for the hotel, hotel-booking, hotel-review, blog/community and report/moderation backend that MK built in M1. Branch `feature/mk-m2-frontend`, cut from `develop`.

## ⚠ This PR also changes the backend

The brief's pages needed a few read endpoints that the M1 backend at release `37b32b2` does not have. They were added to MK's own modules in the first commit of this branch (`feat(backend): read endpoints the MK frontend needs`), with e2e tests. **Run the backend from this branch for the demo.** An older backend answers 404, and the pages below show their error state instead.

| Added | Used by | Why it was needed |
| --- | --- | --- |
| `GET /api/hotels/assigned` (hotel moderator) | every `/moderator/hotel/*` page | Airline moderators already had `GET /api/airlines/assigned`. Hotel moderators had no way to learn their hotel ID. |
| `GET /api/hotel-bookings/:id/review` (owner) → `{ review \| null }` | review section of `/my/hotel-bookings/[id]` | Without it, a traveler cannot find their own review again to edit or delete it (HTL-23). |
| `GET /api/posts/mine/:id` (author) | `/blog/editor/[id]` | `GET /api/posts/:id` only returns published posts, so a draft could not be opened for editing (BLG-04). |
| `GET /api/posts/:id/like` (traveler) → `{ liked, likeCount }` | like button | Show Like or Unlike correctly after a reload (BLG-06). |
| `authorId` on each comment | comment list | Show edit/delete only on your own comments (BLG-07). |

Verified with `npm run test:e2e -- test/hotels.e2e-spec.ts test/blog-community.e2e-spec.ts` (57 passing, including the new cases).

## Routes

| Route | Who | Requirements |
| --- | --- | --- |
| `/hotels` | everyone | HTL-11, HTL-12, GEN-04/05 |
| `/hotels/[hotelId]` | everyone | HTL-02, HTL-15, HTL-24, GEN-09 (report a review) |
| `/hotels/[hotelId]/book` | traveler (guests sign in and return) | HTL-16, HTL-18, PAY-01/02 hand-off |
| `/my/hotel-bookings`, `/my/hotel-bookings/[id]` | traveler | HTL-17, HTL-20, HTL-21, HTL-23 |
| `/moderator/hotel` + `/profile`, `/rooms`, `/reservations`, `/reviews` | hotel moderator | HTL-01, HTL-03..06, HTL-08..10, HTL-22, HTL-26 |
| `/blog`, `/blog/[id]`, `/authors/[id]` | everyone | BLG-02, BLG-05..09, BLG-12, GEN-09 |
| `/blog/manage`, `/blog/editor/new`, `/blog/editor/[id]` | traveler | BLG-01, BLG-03, BLG-04, BLG-08, BLG-10, GEN-08 |
| `/admin/reports` | admin (inside Hassib's admin layout) | GEN-09, GEN-10, GEN-03 |
| Report button on `/itineraries/[id]` (Hassib's page, one line added) | traveler, not the itinerary's owner | GEN-09 |

Navigation: Hotels and Journal in the main header; My hotel stays and My journal posts for travelers; the four hotel workspace entries; Reports for admins.

## How it plugs into teammates' work

- **Hassib:** the shared `api` client, `SessionGuard`, `WorkspaceLayout`, UI primitives and the `useResource` hook. After a hold is created, the booking ID goes to `checkoutPath("hotel", id, "/my/hotel-bookings/<id>")`. Booking status is always re-read from the server, never assumed paid. The report queue sits inside the admin layout.
- **Kuwaity:** country/city come from the shared `ReferenceSelect`, the agreed swap point until Kuwaity's selectors land. There are no hard-coded location lists.
- **Omar:** moderation actions already emit `moderation.*` outbox events, which the audit history shows. The reports page links there and adds no second audit or notification source.
- **Adham:** the same booking groups and status wording, and the same cancellation flow. The server estimate is re-read before the confirmation dialog.

## Rendering choices

- **Search pages** (`/hotels`, `/blog`): static page shells, with search running in the browser against live data. Availability and search results must never be cached.
- **Hotel, post and author detail pages:** rendered on demand, with data read live (no-store). ISR was considered, as the brief suggests, and rejected. A moderator can hide or delete a post, review or author at any time (GEN-10, ACC-12), and an ISR snapshot would keep serving it until the next revalidation. This is the same reasoning as H6's public itineraries.
- **Private pages** (bookings, editor, moderator, admin): client-only behind `SessionGuard`. The backend's role and ownership checks remain the real boundary.

## Design

The pages use the team tokens (black/red/gold on cream) and lean into a travel-magazine style:

- **Hotels:** results read like magazine listings, with the price in the margin. Hotel pages have a gallery, a drop-cap description and "house rules".
- **The Journal (blog):** laid out like a printed journal, with a double-rule masthead, numbered entries and serif article bodies.
- **Workspace pages:** moderator and admin pages stay calm and reuse the shared admin tables.
- **Where the styles live:** in `app/hotels/hotels.module.css` and `app/blog/blog.module.css`. `globals.css` is not changed.

## Verification

```powershell
npx playwright test tests/mk.contract.spec.ts tests/mk-hotels.browser.spec.ts tests/mk-blog.browser.spec.ts
```

`tests/mk-fixture.mjs` is a controlled stand-in for MK's endpoints, shaped like the real views. The browser tests cover the five demos the brief requires, each with a denial or failure path:

1. Guest search → detail → back (state kept) → pick 2 rooms → sign in → guest allocation, including an over-occupancy error → real hold → checkout link.
2. A conflicting hold reports that nothing was held and how to retry. An invalid search never reaches the API.
3. Moderator: add a room (duplicate name refused), block dates (reserved dates refused), delete refused for a reserved room, booked nights shown in the calendar, tiers edited (duplicate threshold refused), reservations listed, review reply shown publicly without the moderator's name. Travelers and unassigned moderators are denied.
4. Blog: published posts only, no drafts; search and tag use the real query names; like/unlike from server counts; own-comment edit/delete only; report once, then duplicate feedback. Author flow: drafts stay private, a failed save keeps the text, image validation and upload, publish, delete.
5. An admin hides a reported post and the public page really loses it. A traveler cannot open the queue. A traveler can report someone else's public itinerary, but the owner gets no report button.

Not covered by these tests: the real NestJS/Atlas backend, Stripe and webhook settlement (Hassib's checkout covers those), and real email. The real-backend demo is run with seeded accounts on the team backend built from this branch.

### Real-backend check (10 Dec)

The same journeys were run once more against this branch's real NestJS backend (`node dist/main.js`) on a throwaway local MongoDB replica set. Reference data and the admin came from the backend's own seed scripts; the hotel, moderator, travelers and posts were created through the real API. All 8 journeys passed:

- Moderator adds two rooms, opens bookable dates and saves tiers. The server refuses a duplicate room name, and the form catches a duplicate tier.
- Guest search → detail → back → sign in → a real two-room hold of $630.00 → checkout link. The booking page still says `Pending Payment`.
- The moderator sees the reservation. The server refuses blocking the held nights ("Blocked dates overlap an existing reservation") and deleting the reserved room. Held nights show as "Hold" in the calendar until payment gives them a reference.
- Travelers are denied `/moderator/hotel/*` and `/admin/reports`.
- A draft is private (guests get 404). The real PNG upload, publish, author page and tag filter all work.
- Like/unlike works from server counts. A reader edits their own comment, the author sees no Edit on it, and a second report gets the duplicate message.
- The admin hides the reported post, and guests lose it.

Still not checked against the real backend: payment confirmation (no Stripe keys locally, so nothing reached `Confirmed`), cancellation with a real refund, and writing a review, which needs a stay that has already ended. Those belong to the team demo with Hassib's checkout.
