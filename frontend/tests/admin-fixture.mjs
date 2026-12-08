// Isolated synthetic administration API. Never imported by application/NestJS code.
const hotelId = "507f1f77bcf86cd799439099", airlineId = "507f1f77bcf86cd799439098";
let records = [], bookings = [], providerStates = {}, calls = [], failure = null;
const id = (i) => (4096 + i).toString(16).padStart(24, "0");
const json = (res, code, body) => { res.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(code === 204 ? undefined : JSON.stringify(body)); return true; };
const fail = (res, status, message) => json(res, status, { statusCode: status, message, error: "Controlled administration error" });
const pageOf = (data, page) => ({ data: data.slice((page - 1) * 10, page * 10), meta: { page, limit: 10, total: data.length, totalPages: Math.ceil(data.length / 10) } });
export async function handleAdmin(req, res, ctx) {
  const url = new URL(req.url, "http://fixture.invalid"), path = url.pathname;
  if (path === "/api/__admin/seed") {
    records = Array.from({ length: 24 }, (_, i) => {
      const roles = [i === 3 ? "admin" : i % 4 === 1 ? "airline_moderator" : i % 4 === 0 && i > 0 ? "hotel_moderator" : "traveler"];
      const user = { id: id(i), fullName: i === 3 ? "Protected Administrator" : `Account ${String(i).padStart(2, "0")}`, email: `admin-target-${i}@example.test`, roles, status: i === 1 ? "suspended" : i === 2 ? "deactivated" : "active", phone: null, preferredCurrency: null, mustChangePassword: false };
      const account = { user, passwordHash: ctx.hash("ControlledFixture1"), failed: 0 };
      ctx.accounts.set(user.email, account);
      return { ...account, createdAt: i === 2 ? null : "2026-11-20T00:00:00.000Z" };
    });
    bookings = Array.from({ length: 23 }, (_, i) => ({ id: id(100 + i), type: i % 2 ? "flight" : "hotel", reference: i === 2 ? null : `BK-${String(i).padStart(2, "0")}`, user: { id: id(i % 24), name: `Guest ${i}` }, provider: { id: i % 2 ? airlineId : hotelId, name: i % 2 ? "Synthetic Airline" : "Synthetic Hotel" }, dates: { from: `2027-01-${String(i + 1).padStart(2, "0")}`, to: `2027-01-${String(i + 2).padStart(2, "0")}` }, amountMinor: 12345 + i, currency: "USD", status: ["Confirmed", "Pending Payment", "Expired", "Completed", "Cancelled"][i % 5], createdAt: "2026-11-20T00:00:00.000Z" }));
    providerStates = { [hotelId]: "active", [airlineId]: "active" }; calls = []; failure = null;
    return json(res, 200, { hotelId, airlineId, accountId: id(0) });
  }
  if (path === "/api/__admin/failure") { failure = await ctx.bodyOf(req); return json(res, 204); }
  if (path === "/api/__admin/stats") return json(res, 200, { calls, providerStates });
  if (!path.startsWith("/api/admin/")) return false;
  const { session, cookies } = ctx;
  if (!session || session.expired || session.access !== cookies.giu_session) return fail(res, 401, "Authentication required");
  if (!session.user.roles.includes("admin") || session.user.mustChangePassword) return fail(res, 403, "Administrator permission required");
  calls.push({ path, method: req.method, query: Object.fromEntries(url.searchParams) }); // Never retain password bodies.
  if (failure && (!failure.match || path.includes(failure.match))) { const current = failure; failure = null; return fail(res, current.status, current.message ?? "Controlled service failure"); }
  if (path === "/api/admin/accounts" && req.method === "GET") {
    let result = records.map(({ user, createdAt }) => ({ id: user.id, fullName: user.fullName, email: user.email, roles: user.roles, status: user.status, createdAt }));
    const query = url.searchParams;
    if (query.get("search")) result = result.filter((a) => `${a.fullName} ${a.email}`.toLowerCase().includes(query.get("search").trim().toLowerCase()));
    if (query.get("role")) result = result.filter((a) => a.roles.includes(query.get("role")));
    if (query.get("status")) result = result.filter((a) => a.status === query.get("status"));
    return json(res, 200, pageOf(result, Number(query.get("page") ?? 1)));
  }
  const status = path.match(/^\/api\/admin\/accounts\/([a-f\d]{24})\/(suspend|reactivate)$/);
  if (status) {
    const target = records.find((a) => a.user.id === status[1]);
    if (!target) return fail(res, 404, "Account not found");
    if (target.user.roles.includes("admin")) return fail(res, 403, "Administrator targets excluded");
    if (target.user.status === "deactivated") return fail(res, 409, "Self-deactivated accounts require a separate recovery policy");
    target.user.status = status[2] === "suspend" ? "suspended" : "active"; ctx.revoke(target); return json(res, 204);
  }
  const reset = path.match(/^\/api\/admin\/users\/([a-f\d]{24})\/reset-password$/);
  if (reset) {
    const target = records.find((a) => a.user.id === reset[1]);
    if (!target) return fail(res, 404, "Account not found");
    if (target.user.roles.includes("admin")) return fail(res, 403, "Administrator targets excluded");
    const body = await ctx.bodyOf(req); if (!ctx.passwordValid(body.password)) return fail(res, 400, "Invalid temporary password");
    const account = ctx.accounts.get(target.user.email); account.passwordHash = ctx.hash(body.password); account.user.mustChangePassword = true; ctx.revoke(account); return json(res, 204);
  }
  if (path === "/api/admin/moderators") {
    const body = await ctx.bodyOf(req);
    if (!ctx.passwordValid(body.password)) return fail(res, 400, "Invalid password");
    const type = body.role === "airline_moderator" ? "airline" : "hotel";
    if (body.providerId !== (type === "airline" ? airlineId : hotelId)) return fail(res, 404, "Matching provider not found");
    if (ctx.accounts.has(body.email)) return fail(res, 409, "Email is already registered");
    const user = { id: id(200 + records.length), fullName: body.fullName, email: body.email, roles: [body.role], status: "active", phone: null, preferredCurrency: null, mustChangePassword: true };
    const account = { user, passwordHash: ctx.hash(body.password), failed: 0 };
    ctx.accounts.set(body.email, account); records.push({ ...account, createdAt: "2026-12-08T00:00:00.000Z" });
    return json(res, 201, { id: user.id, fullName: user.fullName, email: user.email, role: body.role, providerType: type, providerId: body.providerId, mustChangePassword: true });
  }
  const provider = path.match(/^\/api\/admin\/providers\/(hotel|airline)\/([a-f\d]{24})\/(deactivate|reactivate)$/);
  if (provider) {
    if (provider[2] !== (provider[1] === "hotel" ? hotelId : airlineId)) return fail(res, 404, "Provider does not exist");
    providerStates[provider[2]] = provider[3] === "deactivate" ? "deactivated" : "active"; return json(res, 204);
  }
  if (path === "/api/admin/bookings") {
    const q = url.searchParams; let result = bookings;
    if (q.get("type")) result = result.filter((b) => b.type === q.get("type"));
    if (q.get("status")) result = result.filter((b) => b.status === q.get("status"));
    if (q.get("from")) result = result.filter((b) => b.dates.from >= q.get("from"));
    if (q.get("to")) result = result.filter((b) => b.dates.from <= q.get("to"));
    return json(res, 200, pageOf(result, Number(q.get("page") ?? 1)));
  }
  return fail(res, 404, "Not found");
}
