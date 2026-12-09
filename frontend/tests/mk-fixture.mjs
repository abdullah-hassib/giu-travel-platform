// Controlled HTTP stand-in for MK's NestJS hotels, bookings, reviews, blog and reports.
// Shapes follow the real views (hotelView, roomView, bookingView, reviewView, postSummary,
// ownPostView, commentView, reportView); this is test data, never shipped or seeded anywhere real.
import { readFileSync } from "node:fs";

const csv = (name) => { const [header, ...rows] = readFileSync(`../backend/data/reference/${name}.csv`, "utf8").trim().split(/\r?\n/); const keys = header.split(","); return rows.map((row) => Object.fromEntries(row.split(",").map((v, i) => [keys[i], v]))); };
const countries = csv("Countries"), cities = csv("Cities");
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=", "base64");
const DAY = 86_400_000;
const iso = (offset) => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);
const nightsOf = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
const overlaps = (a, b) => a.from < b.to && b.from < a.to;
const page = (rows, number) => ({ data: rows.slice((number - 1) * 10, number * 10), meta: { page: number, limit: 10, total: rows.length, totalPages: Math.ceil(rows.length / 10) } });
const json = (res, status, data) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(status === 204 ? undefined : JSON.stringify(data)); return true; };
const fail = (res, status, message) => json(res, status, { statusCode: status, error: "Controlled MK error", message });
async function body(req) { let raw = ""; for await (const part of req) raw += part; return raw ? JSON.parse(raw) : {}; }
async function drain(req) { for await (const part of req) void part; }

let active = false, seq = 0, s;
const id = (prefix) => `${prefix}${(++seq).toString(16).padStart(24 - prefix.length, "0")}`;
export const AUTHOR = "507f1f77bcf86cd7994390a1";

function seed(ownerId, options = {}) {
  active = true; seq = 0;
  const hotel = (name, cityId, countryCode, starRating, extra = {}) => ({ id: id("aa"), name, description: `${name} sits a short walk from the old town.\nQuiet rooms, a courtyard and breakfast on the roof.`, address: "12 Corniche Street", cityId, countryCode, starRating, amenities: ["Wi-Fi", "Rooftop breakfast", "Airport shuttle"], images: [], checkInTime: "14:00", checkOutTime: "12:00", cancellationTiers: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 2, refundPercent: 50 }], active: true, ...extra });
  const h1 = hotel("Courtyard House", "cairo", "EG", 4), h2 = hotel("Nile Corner Inn", "cairo", "EG", 3), h3 = hotel("Thames Row", "london", "GB", 5);
  const room = (hotelId, name, type, maxOccupancy, price) => ({ id: id("bb"), hotelId, name, type, beds: Math.ceil(maxOccupancy / 2), maxOccupancy, pricePerNightMinor: price, currency: "USD", availability: [{ from: iso(-30), to: iso(200) }], blocked: [], active: true });
  const rooms = [room(h1.id, "101", "Double", 2, 12000), room(h1.id, "102", "Twin", 2, 9000), room(h1.id, "201", "Family", 4, 20000), room(h2.id, "1", "Double", 2, 7000), room(h3.id, "A", "Suite", 3, 30000)];
  const [r101, r102] = rooms;
  const booking = (userId, guestName, status, checkIn, checkOut, roomList, extra = {}) => {
    const nights = nightsOf(checkIn, checkOut);
    return { id: id("cc"), userId, reference: status === "Pending Payment" || status === "Expired" ? null : `HTL-${seq}`, status, hotel: { id: h1.id, name: h1.name }, guestName, checkIn, checkOut, nights,
      rooms: roomList.map((r) => ({ roomId: r.id, name: r.name, type: r.type, adults: 2, childrenAges: [], pricePerNightMinor: r.pricePerNightMinor, subtotalMinor: r.pricePerNightMinor * nights })),
      totalMinor: roomList.reduce((sum, r) => sum + r.pricePerNightMinor * nights, 0), currency: "USD", holdExpiresAt: null,
      policies: { checkInTime: "14:00", checkOutTime: "12:00", cancellationTiers: h1.cancellationTiers }, cancelled: null, createdAt: new Date().toISOString(), ...extra };
  };
  const owner = ownerId ?? "507f1f77bcf86cd7994390ff";
  const bookings = [
    booking(owner, "Test Traveler", "Confirmed", iso(20), iso(23), [r101]),
    booking(owner, "Test Traveler", "Completed", iso(-10), iso(-7), [r102]),
    booking(owner, "Test Traveler", "Expired", iso(30), iso(31), [r102]),
    booking("507f1f77bcf86cd7994390b2", "Other Guest", "Confirmed", iso(40), iso(42), [r102]),
  ];
  const review = { id: id("dd"), bookingId: id("cc"), hotelId: h1.id, userId: "507f1f77bcf86cd7994390b2", rating: 5, comment: "Lovely courtyard and very kind staff.", authorName: "Lena Gast", createdAt: "2026-11-02T10:00:00.000Z", updatedAt: "2026-11-02T10:00:00.000Z", reply: null, hidden: false };
  const post = (authorId, authorName, title, status, tags = [], extra = {}) => ({ id: id("ee"), authorId, authorName, title, body: `${title} began on a grey morning.\n\nBy noon the light had changed, and so had our plans.`, tags, images: [], status, hidden: false, publishedAt: status === "published" ? `2026-11-${String(10 + seq % 15).padStart(2, "0")}T09:00:00.000Z` : null, likeCount: 0, commentCount: 0, createdAt: "2026-11-01T09:00:00.000Z", updatedAt: "2026-11-01T09:00:00.000Z", ...extra });
  const posts = [post(AUTHOR, "Amira Writer", "Three slow days in Cairo", "published", ["egypt", "food"]), post(AUTHOR, "Amira Writer", "Night train notes", "published", ["trains"]), post(AUTHOR, "Amira Writer", "Unfinished draft about Luxor", "draft"),
    ...(ownerId ? [post(ownerId, "Test Traveler", "My first market morning", "published", ["markets"]), post(ownerId, "Test Traveler", "Private notes before Berlin", "draft")] : [])];
  const comments = [{ id: id("ff"), postId: posts[0].id, authorId: "507f1f77bcf86cd7994390b2", authorName: "Rami Reader", body: "Saving this for my trip!", createdAt: "2026-11-12T09:00:00.000Z", updatedAt: "2026-11-12T09:00:00.000Z" }];
  posts[0].commentCount = 1;
  const reports = [{ id: id("ab"), targetType: "post", targetId: posts[1].id, targetAuthorId: AUTHOR, targetPreview: posts[1].title, reason: "Advertising in the text", reporterName: "Rami Reader", status: "open", createdAt: "2026-11-20T09:00:00.000Z", resolvedAt: null, reporterId: "x" }];
  s = { hotels: [h1, h2, h3], rooms, bookings, reviews: [review], posts, comments, likes: new Set(), reports, conflict: options.conflict ?? false, assigned: h1.id, calls: [] };
  return { hotelId: h1.id, otherHotelId: h2.id, roomIds: rooms.slice(0, 3).map((r) => r.id), bookingIds: bookings.map((b) => b.id), postIds: posts.map((p) => p.id), reviewId: review.id, reportId: reports[0].id };
}

const rating = (hotel) => { const visible = s.reviews.filter((r) => r.hotelId === hotel.id && !r.hidden); return { averageRating: visible.length ? Math.round(visible.reduce((a, r) => a + r.rating, 0) / visible.length * 10) / 10 : null, ratingCount: visible.length }; };
const hotelView = (h) => ({ ...h, ...rating(h) });
const roomBusy = (room, stay) => s.bookings.some((b) => ["Confirmed", "Pending Payment"].includes(b.status) && b.rooms.some((r) => r.roomId === room.id) && overlaps(stay, { from: b.checkIn, to: b.checkOut }));
const roomOpen = (room, stay) => room.active && room.availability.some((r) => r.from <= stay.from && r.to >= stay.to) && !room.blocked.some((r) => overlaps(r, stay)) && !roomBusy(room, stay);
const freeRooms = (hotel, stay) => s.rooms.filter((r) => r.hotelId === hotel.id && roomOpen(r, stay)).sort((a, b) => a.pricePerNightMinor - b.pricePerNightMinor)
  .map((r) => ({ id: r.id, name: r.name, type: r.type, beds: r.beds, maxOccupancy: r.maxOccupancy, pricePerNightMinor: r.pricePerNightMinor, totalMinor: r.pricePerNightMinor * nightsOf(stay.from, stay.to), currency: "USD" }));
function bookingView(b) {
  const { userId: _owner, cancelled, ...rest } = b; void _owner;
  const today = iso(0), days = nightsOf(today, b.checkIn);
  const tier = [...b.policies.cancellationTiers].filter((t) => t.daysBefore <= days).sort((x, y) => y.daysBefore - x.daysBefore)[0];
  const cancellation = b.status === "Cancelled" ? { cancellable: false, ...cancelled } : b.status === "Confirmed" && b.checkIn > today ? { cancellable: true, refundPercent: tier?.refundPercent ?? 0, refundMinor: Math.round(b.totalMinor * (tier?.refundPercent ?? 0) / 100), cancelledAt: null } : null;
  return { ...rest, guests: { adults: b.rooms.reduce((a, r) => a + r.adults, 0), children: b.rooms.reduce((a, r) => a + r.childrenAges.length, 0) }, cancellation };
}
const reviewView = (r) => ({ id: r.id, bookingId: r.bookingId, hotelId: r.hotelId, rating: r.rating, comment: r.comment, authorName: r.authorName, createdAt: r.createdAt, updatedAt: r.updatedAt, reply: r.reply });
const summary = (p) => ({ id: p.id, title: p.title, excerpt: p.body.slice(0, 160), author: { id: p.authorId, name: p.authorName }, publishedAt: p.publishedAt, tags: p.tags, likeCount: p.likeCount, commentCount: p.commentCount });
const own = (p) => { const { authorId: _a, authorName: _n, ...rest } = p; void _a; void _n; return rest; };
const visible = (p) => p && p.status === "published" && !p.hidden;

/** Runs before the shared fixtures; returns false for anything MK does not own. */
export async function handleMk(req, res, { session, cookies }) {
  const url = new URL(req.url, "http://mk.invalid"), path = url.pathname, q = url.searchParams, method = req.method;
  if (path === "/api/__mk/seed") { const options = await body(req); return json(res, 200, seed(session?.user.id, options)); }
  if (path === "/api/__mk/state") return json(res, 200, s);
  if (!active) return false;
  const signedIn = session && !session.expired && session.access === cookies.giu_session;
  const user = signedIn ? session.user : null;
  const need = (...roles) => { if (!user) { fail(res, 401, "Authentication required"); return false; } if (!roles.some((r) => user.roles.includes(r))) { fail(res, 403, "Forbidden resource"); return false; } return true; };
  let m;
  s.calls.push({ method, path, query: Object.fromEntries(q) });

  if ((m = path.match(/^\/api\/media\/([\w.-]+)$/))) { res.writeHead(200, { "Content-Type": "image/png" }); res.end(png); return true; }

  // ---- hotels (public)
  if (path === "/api/hotels/search") {
    const allowed = ["page", "cityId", "countryCode", "checkIn", "checkOut", "guests", "rooms", "minPriceMinor", "maxPriceMinor", "minRating", "sortBy", "order"];
    const extra = [...q.keys()].filter((k) => !allowed.includes(k));
    if (extra.length) return fail(res, 400, extra.map((k) => `property ${k} should not exist`));
    if (!q.get("cityId") && !q.get("countryCode")) return fail(res, 400, "Search by cityId or countryCode");
    const stay = { from: q.get("checkIn"), to: q.get("checkOut") };
    if (stay.to <= stay.from) return fail(res, 400, "Check-out must be after check-in");
    if (stay.from < iso(0)) return fail(res, 400, "Check-in cannot be in the past");
    const wanted = Number(q.get("rooms") ?? 1), guests = Number(q.get("guests"));
    const results = s.hotels.filter((h) => h.active && (!q.get("cityId") || h.cityId === q.get("cityId")) && (!q.get("countryCode") || h.countryCode === q.get("countryCode"))).flatMap((h) => {
      const free = freeRooms(h, stay);
      if (free.length < wanted || free.map((r) => r.maxOccupancy).sort((a, b) => b - a).slice(0, wanted).reduce((a, b) => a + b, 0) < guests) return [];
      const price = Math.min(...free.map((r) => r.pricePerNightMinor)), rated = rating(h);
      if (q.get("minPriceMinor") && price < Number(q.get("minPriceMinor"))) return [];
      if (q.get("maxPriceMinor") && price > Number(q.get("maxPriceMinor"))) return [];
      if (q.get("minRating") && (rated.averageRating ?? 0) < Number(q.get("minRating"))) return [];
      return [{ id: h.id, name: h.name, cityId: h.cityId, countryCode: h.countryCode, address: h.address, starRating: h.starRating, image: h.images[0]?.url ?? null, ...rated, freeRooms: free.length, pricePerNightMinor: price, currency: "USD" }];
    }).sort((a, b) => a.pricePerNightMinor - b.pricePerNightMinor);
    return json(res, 200, page(results, Number(q.get("page") ?? 1)));
  }
  if (path === "/api/hotels/assigned") {
    if (!need("hotel_moderator")) return true;
    if (user.email.includes("unassigned")) return fail(res, 403, "A hotel moderator assignment is required");
    return json(res, 200, hotelView(s.hotels.find((h) => h.id === s.assigned)));
  }
  if ((m = path.match(/^\/api\/hotels\/([a-f\d]{24})(\/.*)?$/))) {
    const hotel = s.hotels.find((h) => h.id === m[1]), rest = m[2] ?? "";
    if (!hotel) return fail(res, 404, "Hotel not found");
    const manage = () => { if (!need("hotel_moderator")) return false; if (hotel.id !== s.assigned) { fail(res, 403, "You can only manage your assigned hotel"); return false; } return true; };
    if (rest === "" && method === "GET") {
      if (!hotel.active) return fail(res, 404, "Hotel not found");
      if (q.get("checkIn") && q.get("checkOut")) return json(res, 200, { ...hotelView(hotel), availableRooms: freeRooms(hotel, { from: q.get("checkIn"), to: q.get("checkOut") }) });
      return json(res, 200, hotelView(hotel));
    }
    if (rest === "/reviews") { const list = s.reviews.filter((r) => r.hotelId === hotel.id && !r.hidden).reverse().map(reviewView); return json(res, 200, { ...rating(hotel), ...page(list, Number(q.get("page") ?? 1)) }); }
    if (!manage()) return true;
    if (rest === "" && method === "PATCH") { Object.assign(hotel, await body(req)); return json(res, 200, hotelView(hotel)); }
    if (rest === "/policies" && method === "PUT") {
      const input = await body(req), days = input.cancellationTiers.map((t) => t.daysBefore);
      if (new Set(days).size !== days.length) return fail(res, 400, "Each cancellation tier needs a different daysBefore");
      Object.assign(hotel, { checkInTime: input.checkInTime, checkOutTime: input.checkOutTime, cancellationTiers: [...input.cancellationTiers].sort((a, b) => b.daysBefore - a.daysBefore) });
      return json(res, 200, hotelView(hotel));
    }
    if (rest === "/images" && method === "POST") { await drain(req); if (hotel.images.length >= 5) return fail(res, 400, "A hotel can have at most 5 images"); const image = id("fa"); hotel.images.push({ id: `${image}.png`, url: `/api/media/${image}.png` }); return json(res, 201, hotelView(hotel)); }
    if ((m = rest.match(/^\/images\/(.+)$/)) && method === "DELETE") { hotel.images = hotel.images.filter((i) => i.id !== m[1]); return json(res, 200, hotelView(hotel)); }
    if (rest === "/reservations") { const list = s.bookings.filter((b) => b.hotel.id === hotel.id && (!q.get("status") || b.status === q.get("status"))).map(bookingView); return json(res, 200, page(list, Number(q.get("page") ?? 1))); }
    if (rest === "/availability") {
      const from = q.get("from"), count = nightsOf(from, q.get("to"));
      const data = s.rooms.filter((r) => r.hotelId === hotel.id).map((room) => ({ roomId: room.id, name: room.name, active: room.active, nights: Array.from({ length: count }, (_, i) => {
        const date = new Date(Date.parse(from) + i * DAY).toISOString().slice(0, 10), night = { from: date, to: new Date(Date.parse(date) + DAY).toISOString().slice(0, 10) };
        const b = s.bookings.find((x) => ["Confirmed", "Pending Payment"].includes(x.status) && x.rooms.some((r) => r.roomId === room.id) && overlaps(night, { from: x.checkIn, to: x.checkOut }));
        if (b) return { date, status: "Booked", bookingId: b.id, reference: b.reference };
        if (room.blocked.some((r) => overlaps(r, night))) return { date, status: "Blocked" };
        return { date, status: room.availability.some((r) => r.from <= night.from && r.to >= night.to) ? "Available" : "Unavailable" };
      }) }));
      return json(res, 200, page(data, Number(q.get("page") ?? 1)));
    }
    if (rest === "/rooms" && method === "GET") return json(res, 200, page(s.rooms.filter((r) => r.hotelId === hotel.id), Number(q.get("page") ?? 1)));
    if (rest === "/rooms" && method === "POST") {
      const input = await body(req);
      if (s.rooms.some((r) => r.hotelId === hotel.id && r.name === input.name)) return fail(res, 409, "A room with this name already exists in this hotel");
      const room = { id: id("bb"), hotelId: hotel.id, ...input, currency: "USD", availability: [], blocked: [], active: true };
      s.rooms.push(room); return json(res, 201, room);
    }
    if ((m = rest.match(/^\/rooms\/([a-f\d]{24})(\/availability)?$/))) {
      const room = s.rooms.find((r) => r.id === m[1] && r.hotelId === hotel.id);
      if (!room) return fail(res, 404, "Room not found");
      const reserved = s.bookings.filter((b) => ["Confirmed", "Pending Payment"].includes(b.status) && b.rooms.some((r) => r.roomId === room.id)).map((b) => ({ from: b.checkIn, to: b.checkOut }));
      if (m[2] && method === "POST") { const range = await body(req); if (room.availability.some((r) => overlaps(r, range))) return fail(res, 409, "This range overlaps an existing availability range"); room.availability.push(range); return json(res, 201, room); }
      if (m[2] && method === "PATCH") {
        const input = await body(req);
        if (input.blocked?.some((range) => reserved.some((r) => overlaps(range, r)))) return fail(res, 409, "Blocked dates overlap an existing reservation");
        if (input.availability && reserved.some((r) => !input.availability.some((a) => a.from <= r.from && a.to >= r.to))) return fail(res, 409, "Availability cannot be removed for reserved dates");
        Object.assign(room, input); return json(res, 200, room);
      }
      if (method === "PATCH") { const input = await body(req); if (input.active === false && reserved.length) return fail(res, 409, "This room has upcoming reservations"); Object.assign(room, input); return json(res, 200, room); }
      if (method === "DELETE") { if (s.bookings.some((b) => b.rooms.some((r) => r.roomId === room.id))) return fail(res, 409, "The room has reservations; deactivate it instead"); s.rooms = s.rooms.filter((r) => r !== room); return json(res, 204); }
    }
    return fail(res, 404, "Not found");
  }

  // ---- bookings and reviews (only those this fixture created; others fall through to checkout-fixture)
  if (path === "/api/hotel-bookings" && method === "POST") {
    if (!need("traveler")) return true;
    const input = await body(req), hotel = s.hotels.find((h) => h.id === input.hotelId), stay = { from: input.checkIn, to: input.checkOut };
    if (!input.rooms?.some((r) => r.adults > 0)) return fail(res, 400, "A reservation needs at least one adult");
    if (s.conflict) return fail(res, 409, "Room 102 is not available for these dates");
    const chosen = input.rooms.map((r) => s.rooms.find((x) => x.id === r.roomId));
    if (chosen.some((r) => !r || !roomOpen(r, stay))) return fail(res, 409, "A room is not available for these dates");
    const nights = nightsOf(stay.from, stay.to);
    const booking = { id: id("cc"), userId: user.id, reference: null, status: "Pending Payment", hotel: { id: hotel.id, name: hotel.name }, guestName: user.fullName, checkIn: stay.from, checkOut: stay.to, nights,
      rooms: input.rooms.map((r, i) => ({ roomId: r.roomId, name: chosen[i].name, type: chosen[i].type, adults: r.adults, childrenAges: r.childrenAges ?? [], pricePerNightMinor: chosen[i].pricePerNightMinor, subtotalMinor: chosen[i].pricePerNightMinor * nights })),
      totalMinor: chosen.reduce((a, r) => a + r.pricePerNightMinor * nights, 0), currency: "USD", holdExpiresAt: new Date(Date.now() + 600_000).toISOString(),
      policies: { checkInTime: hotel.checkInTime, checkOutTime: hotel.checkOutTime, cancellationTiers: hotel.cancellationTiers }, cancelled: null, createdAt: new Date().toISOString() };
    s.bookings.push(booking); s.lastBody = input;
    return json(res, 201, bookingView(booking));
  }
  if (path === "/api/hotel-bookings" && method === "GET") {
    if (!need("traveler")) return true;
    const groups = { upcoming: ["Pending Payment", "Confirmed"], past: ["Completed", "Expired"], cancelled: ["Cancelled"] };
    return json(res, 200, page(s.bookings.filter((b) => b.userId === user.id && groups[q.get("group") ?? "upcoming"].includes(b.status)).map(bookingView), Number(q.get("page") ?? 1)));
  }
  if ((m = path.match(/^\/api\/hotel-bookings\/([a-f\d]{24})(\/cancel|\/review)?$/))) {
    const booking = s.bookings.find((b) => b.id === m[1]);
    if (!booking) return false;
    if (!need("traveler", "hotel_moderator", "admin")) return true;
    if (booking.userId !== user.id) return fail(res, 404, "Booking not found");
    if (!m[2]) return json(res, 200, bookingView(booking));
    if (m[2] === "/cancel") {
      const view = bookingView(booking);
      if (!view.cancellation?.cancellable) return fail(res, 409, "Only Confirmed reservations can be cancelled before check-in");
      booking.status = "Cancelled"; booking.cancelled = { refundPercent: view.cancellation.refundPercent, refundMinor: view.cancellation.refundMinor, cancelledAt: new Date().toISOString() };
      return json(res, 200, bookingView(booking));
    }
    const mine = s.reviews.find((r) => r.bookingId === booking.id);
    if (method === "GET") return json(res, 200, { review: mine ? { ...reviewView(mine), hidden: mine.hidden } : null });
    if (booking.status !== "Completed") return fail(res, 409, "Only completed stays can be reviewed");
    if (mine) return fail(res, 409, "You already reviewed this stay");
    const input = await body(req), now = new Date().toISOString();
    const review = { id: id("dd"), bookingId: booking.id, hotelId: booking.hotel.id, userId: user.id, rating: input.rating, comment: input.comment ?? "", authorName: user.fullName, createdAt: now, updatedAt: now, reply: null, hidden: false };
    s.reviews.push(review); return json(res, 201, reviewView(review));
  }
  if ((m = path.match(/^\/api\/reviews\/([a-f\d]{24})(\/reply)?$/))) {
    const review = s.reviews.find((r) => r.id === m[1]);
    if (m[2]) {
      if (!need("hotel_moderator")) return true;
      if (!review || review.hidden || review.hotelId !== s.assigned) return fail(res, 404, "Review not found");
      if (review.reply) return fail(res, 409, "This review already has a hotel reply");
      review.reply = { comment: (await body(req)).comment, createdAt: new Date().toISOString() };
      return json(res, 201, review.reply);
    }
    if (!need("traveler")) return true;
    if (!review || review.userId !== user.id) return fail(res, 404, "Review not found");
    if (method === "PATCH") { Object.assign(review, await body(req), { updatedAt: new Date(Date.now() + 1000).toISOString() }); return json(res, 200, reviewView(review)); }
    if (method === "DELETE") { s.reviews = s.reviews.filter((r) => r !== review); return json(res, 204); }
  }

  // ---- blog
  if (path === "/api/posts" && method === "GET") {
    const term = q.get("search")?.toLowerCase(), tag = q.get("tag");
    const list = s.posts.filter((p) => visible(p) && (!tag || p.tags.includes(tag)) && (!term || p.title.toLowerCase().includes(term) || p.authorName.toLowerCase().includes(term) || p.tags.some((t) => t.includes(term))))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).map(summary);
    return json(res, 200, page(list, Number(q.get("page") ?? 1)));
  }
  if (path === "/api/posts" && method === "POST") {
    if (!need("traveler")) return true;
    const input = await body(req), now = new Date().toISOString();
    const post = { id: id("ee"), authorId: user.id, authorName: user.fullName, title: input.title, body: input.body, tags: input.tags ?? [], images: [], status: input.status ?? "draft", hidden: false, publishedAt: input.status === "published" ? now : null, likeCount: 0, commentCount: 0, createdAt: now, updatedAt: now };
    s.posts.push(post); return json(res, 201, own(post));
  }
  if (path === "/api/posts/mine") { if (!need("traveler")) return true; return json(res, 200, page(s.posts.filter((p) => p.authorId === user.id).map(own), Number(q.get("page") ?? 1))); }
  if ((m = path.match(/^\/api\/posts\/mine\/([a-f\d]{24})$/))) {
    if (!need("traveler")) return true;
    const post = s.posts.find((p) => p.id === m[1]);
    if (!post) return fail(res, 404, "Post not found");
    if (post.authorId !== user.id) return fail(res, 403, "Only the author can change this post");
    return json(res, 200, own(post));
  }
  if ((m = path.match(/^\/api\/posts\/([a-f\d]{24})(\/comments|\/like|\/images(?:\/(.+))?)?$/))) {
    const post = s.posts.find((p) => p.id === m[1]), rest = m[2] ?? "";
    if (rest === "" && method === "GET") return visible(post) ? json(res, 200, { ...summary(post), body: post.body, images: post.images }) : fail(res, 404, "Post not found");
    if (rest === "/comments" && method === "GET") { if (!visible(post)) return fail(res, 404, "Post not found"); return json(res, 200, page(s.comments.filter((c) => c.postId === post.id), Number(q.get("page") ?? 1))); }
    if (!need("traveler")) return true;
    if (!post) return fail(res, 404, "Post not found");
    if (rest === "/comments") {
      if (!visible(post)) return fail(res, 404, "Post not found");
      const text = String((await body(req)).body ?? "").trim();
      if (!text || text.length > 500) return fail(res, 400, ["body must be shorter than or equal to 500 characters"]);
      const now = new Date().toISOString(), comment = { id: id("ff"), postId: post.id, authorId: user.id, authorName: user.fullName, body: text, createdAt: now, updatedAt: now };
      s.comments.push(comment); post.commentCount++; return json(res, 201, comment);
    }
    if (rest === "/like") {
      if (!visible(post)) return fail(res, 404, "Post not found");
      const key = `${post.id}:${user.id}`;
      if (method === "GET") return json(res, 200, { liked: s.likes.has(key), likeCount: post.likeCount });
      if (method === "POST") { if (s.likes.has(key)) return fail(res, 409, "You already liked this post"); s.likes.add(key); post.likeCount++; return json(res, 201, { liked: true, likeCount: post.likeCount }); }
      if (!s.likes.has(key)) return fail(res, 404, "You have not liked this post");
      s.likes.delete(key); post.likeCount--; return json(res, 200, { liked: false, likeCount: post.likeCount });
    }
    if (post.authorId !== user.id) return fail(res, 403, "Only the author can change this post");
    if (rest.startsWith("/images")) {
      if (method === "POST") { await drain(req); if (s.failUpload) return fail(res, 400, "Only JPG and PNG images are allowed"); const image = id("fb"); post.images.push({ id: `${image}.png`, url: `/api/media/${image}.png` }); return json(res, 201, own(post)); }
      post.images = post.images.filter((i) => i.id !== m[3]); return json(res, 200, own(post));
    }
    if (method === "PATCH") { const input = await body(req); if (input.status === "published" && !post.publishedAt) post.publishedAt = new Date().toISOString(); Object.assign(post, input, { updatedAt: new Date().toISOString() }); return json(res, 200, own(post)); }
    if (method === "DELETE") { s.posts = s.posts.filter((p) => p !== post); return json(res, 204); }
  }
  if ((m = path.match(/^\/api\/comments\/([a-f\d]{24})$/))) {
    if (!need("traveler")) return true;
    const comment = s.comments.find((c) => c.id === m[1]);
    if (!comment) return fail(res, 404, "Comment not found");
    if (comment.authorId !== user.id) return fail(res, 403, "Only the author can change this comment");
    if (method === "PATCH") { comment.body = (await body(req)).body.trim(); comment.updatedAt = new Date(Date.now() + 1000).toISOString(); return json(res, 200, comment); }
    s.comments = s.comments.filter((c) => c !== comment); s.posts.find((p) => p.id === comment.postId).commentCount--; return json(res, 204);
  }
  if ((m = path.match(/^\/api\/authors\/([a-f\d]{24})$/))) {
    const posts = s.posts.filter((p) => p.authorId === m[1]);
    if (!posts.length) return fail(res, 404, "Author not found");
    return json(res, 200, { id: m[1], name: posts[0].authorName, joinedAt: "2026-09-01T00:00:00.000Z", posts: page(posts.filter(visible).map(summary), Number(q.get("postsPage") ?? 1)), itineraries: page([], 1) });
  }

  // ---- reports and moderation
  if (path === "/api/reports" && method === "POST") {
    if (!need("traveler")) return true;
    const input = await body(req);
    if (s.reports.some((r) => r.reporterId === user.id && r.targetId === input.targetId)) return fail(res, 409, "You already reported this content");
    s.reports.push({ id: id("ac"), ...input, targetAuthorId: AUTHOR, targetPreview: "Reported content", reporterName: user.fullName, reporterId: user.id, status: "open", createdAt: new Date().toISOString(), resolvedAt: null });
    return json(res, 201, { ok: true });
  }
  if (path === "/api/admin/reports" || (m = path.match(/^\/api\/admin\/reports\/([a-f\d]{24})$/))) {
    if (!need("admin")) return true;
    if (method === "GET") return json(res, 200, page(s.reports.filter((r) => r.status === (q.get("status") ?? "open")).map(({ reporterId: _r, ...r }) => { void _r; return r; }), Number(q.get("page") ?? 1)));
    const report = s.reports.find((r) => r.id === m[1]), { action } = await body(req);
    if (!report) return fail(res, 404, "Report not found");
    if (report.status !== "open") return fail(res, 409, "This report is already resolved");
    const now = new Date().toISOString();
    if (action === "dismiss") Object.assign(report, { status: "dismissed", resolvedAt: now });
    else {
      const post = s.posts.find((p) => p.id === report.targetId);
      if (post) { if (action === "hide") post.hidden = true; else s.posts = s.posts.filter((p) => p !== post); }
      for (const other of s.reports.filter((r) => r.targetId === report.targetId && r.status === "open")) Object.assign(other, { status: action === "hide" ? "hidden" : "deleted", resolvedAt: now });
    }
    const { reporterId: _r, ...view } = report; void _r;
    return json(res, 200, view);
  }
  return false;
}

/** Official reference rows for the selectors, only after an MK seed and only if no other fixture answered. */
export function handleMkReferences(req, res) {
  if (!active) return false;
  const url = new URL(req.url, "http://mk.invalid"), kind = url.pathname.split("/").at(-1);
  if (!["/api/countries", "/api/cities"].includes(url.pathname)) return false;
  let rows = kind === "countries" ? countries : cities;
  if (kind === "cities" && url.searchParams.get("countryCode")) rows = rows.filter((c) => c.country_code === url.searchParams.get("countryCode"));
  return json(res, 200, page(rows, Number(url.searchParams.get("page") ?? 1)));
}
