// Controlled API outcomes only. Never imported by application or real NestJS code.
const entries = new Map();
const paymentIndex = new Map();
const refundIndex = new Map();
const providerId = "507f1f77bcf86cd799439099";
const token = "a".repeat(64);
function payload(request) { return new Promise((resolve, reject) => { let text = ""; request.on("data", (chunk) => { text += chunk; }); request.on("end", () => { try { resolve(text ? JSON.parse(text) : {}); } catch (error) { reject(error); } }); }); }
const fail = (res, code, message, path) => json(res, code, { statusCode: code, error: "HTTP Error", message, path, timestamp: new Date().toISOString() });
function json(res, code, body) { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(JSON.stringify(body)); return true; }
function booking(entry) { return { id: entry.id, reference: entry.state === "Confirmed" ? "TEST-VERIFIED" : null, status: entry.state, currency: "USD", ...(entry.type === "flight" ? { totalAmountMinor: 24000 } : { totalMinor: 24000 }), holdExpiresAt: entry.type === "hotel" && entry.state !== "Pending Payment" ? null : entry.deadline }; }
function review(entry) {
  return { bookingId: entry.id, bookingType: entry.type, providerId, amountMinor: 24000, currency: "USD", holdExpiresAt: entry.deadline, policyToken: entry.token, policies: entry.type === "hotel" ?
    { type: "hotel", checkInTime: "14:00", checkOutTime: "11:00", cancellation: [{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 1, refundPercent: 50 }] } :
    { type: "flight", cancellation: [{ daysBefore: 7, refundPercent: 80 }], baggage: [{ segmentId: "outbound", cabin: "Economy", freeBagCount: 1, maxWeightKg: 23, extraBagPriceMinor: 3000, maxExtraBags: 2 }] },
    canAccept: entry.state === "Pending Payment" && Date.parse(entry.deadline) > Date.now(), accepted: entry.accepted, acceptedAt: entry.accepted ? entry.acceptedAt : null };
}
function payment(entry) {
  return { id: entry.paymentId, bookingId: entry.id, bookingType: entry.type, amountMinor: 24000, currency: "USD", status: entry.paymentState, fulfillment: entry.fulfillment, stripePaymentId: "pi_ControlledOnly", holdExpiresAt: entry.deadline, policiesAcceptedAt: entry.acceptedAt, refunds: entry.refunds };
}
function attempt(entry) { return { payment: payment(entry), clientSecret: entry.nullSecret || entry.paymentState === "succeeded" ? null : "pi_ControlledOnly_secret_NotARealSecret" }; }
export async function handleCheckout(request, response, session, cookies) {
  const path = new URL(request.url, "http://fixture.invalid").pathname;
  if (path === "/api/__checkout/seed") {
    const body = await payload(request);
    const paymentId = `${body.id.slice(0, 22)}ee`;
    const refundId = `${body.id.slice(0, 22)}ff`;
    const entry = { id: body.id, type: body.type, scenario: body.scenario ?? "normal", token, accepted: false, deadline: new Date(Date.now() + (body.scenario === "expired" ? -60000 : 600000)).toISOString(), state: body.scenario === "expired" ? "Expired" : "Pending Payment", paymentId, refundId, paymentState: "requires_payment_method", fulfillment: "pending", acceptedAt: new Date().toISOString(), refunds: [], counts: { accept: 0, create: 0, retry: 0, confirm: 0 } };
    entries.set(`${entry.type}:${entry.id}`, entry); paymentIndex.set(paymentId, entry); refundIndex.set(refundId, entry);
    return json(response, 200, { paymentId, refundId });
  }
  if (path === "/api/__checkout/stats") {
    const entry = entries.get(new URL(request.url, "http://fixture.invalid").searchParams.get("key"));
    return json(response, 200, entry?.counts ?? {});
  }
  if (path === "/api/__checkout/stripe") {
    const body = await payload(request);
    const entry = paymentIndex.get(body.paymentId);
    if (!entry) return fail(response, 404, "Payment not found", path);
    entry.counts.confirm++;
    if (entry.scenario === "decline" && entry.counts.confirm === 1) { entry.paymentState = "requires_payment_method"; return json(response, 200, { result: "declined" }); }
    if (entry.scenario === "network") return json(response, 200, { result: "network" });
    if (entry.scenario === "action") { entry.paymentState = "requires_action"; return json(response, 200, { result: "requires_action" }); }
    // A simulated client success updates gateway status only, not settlement/booking.
    entry.paymentState = "succeeded";
    return json(response, 200, { result: "succeeded" });
  }
  if (path === "/api/__checkout/settle") {
    const body = await payload(request);
    const entry = paymentIndex.get(body.paymentId);
    entry.paymentState = "succeeded"; entry.fulfillment = body.expired ? "expired" : "confirmed"; entry.state = body.expired ? "Expired" : "Confirmed";
    return json(response, 200, { ok: true }); // Synthetic backend webhook outcome, not a genuine Stripe webhook.
  }
  if (path === "/api/__checkout/refund") {
    const body = await payload(request); const entry = refundIndex.get(body.id);
    entry.refunds = [{ id: entry.refundId, paymentId: entry.paymentId, bookingId: entry.id, bookingType: entry.type, amountMinor: 12000, currency: "USD", status: body.status ?? "Pending", reason: body.reason ?? "user_cancellation" }];
    return json(response, 200, { ok: true });
  }
  const resource = path.match(/^\/api\/(flight-bookings|hotel-bookings|payments|refunds)\/([a-f\d]{24})(\/retry)?$/);
  const policy = path.match(/^\/api\/bookings\/(flight|hotel)\/([a-f\d]{24})\/(policies|accept-policies)$/);
  if (!resource && !policy && path !== "/api/payments") return false;
  if (!session || session.expired || session.access !== cookies.giu_session) return fail(response, 401, "Authentication required", path);
  if (!session.user.roles.includes("traveler") || session.user.mustChangePassword) return fail(response, 403, "Traveler access required", path);
  let entry;
  if (policy) entry = entries.get(`${policy[1]}:${policy[2]}`);
  else if (resource) entry = resource[1] === "payments" ? paymentIndex.get(resource[2]) : resource[1] === "refunds" ? refundIndex.get(resource[2]) : entries.get(`${resource[1] === "flight-bookings" ? "flight" : "hotel"}:${resource[2]}`);
  else { const body = await payload(request); entry = entries.get(`${body.bookingType}:${body.bookingId}`); }
  if (!entry || entry.scenario === "foreign") return fail(response, 404, "Booking or payment not found", path);
  if (entry.scenario === "unavailable") return fail(response, 503, "Checkout service unavailable", path);
  if (policy) {
    if (policy[3] === "policies") return json(response, 200, review(entry));
    entry.counts.accept++;
    const body = await payload(request);
    if (entry.scenario === "stale" && entry.counts.accept === 1) { entry.token = "b".repeat(64); return fail(response, 409, "Booking or policies changed; review them again", path); }
    if (!review(entry).canAccept || body.accepted !== true || body.policyToken !== entry.token) return fail(response, 409, "Review current booking policies before paying", path);
    entry.accepted = true; return json(response, 200, review(entry));
  }
  if (resource?.[1].endsWith("-bookings")) return json(response, 200, booking(entry));
  if (resource?.[1] === "refunds") return entry.refunds.length ? json(response, 200, entry.refunds[0]) : fail(response, 404, "Refund not found", path);
  if (request.method === "GET") return json(response, 200, payment(entry));
  if (!review(entry).canAccept || !entry.accepted) return fail(response, 409, "Payment requires an active policy-accepted hold", path);
  if (resource?.[3]) entry.counts.retry++; else entry.counts.create++;
  if (entry.scenario === "null-secret") { entry.paymentState = "succeeded"; entry.nullSecret = true; }
  if (entry.scenario === "processing") entry.paymentState = "processing";
  return json(response, path === "/api/payments" ? 201 : 200, attempt(entry));
}
