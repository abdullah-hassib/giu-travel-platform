// Synthetic HTTP contract server, never shipped as an application API.
// Cookie flags/paths, envelopes and role codes mirror the inspected NestJS source.
import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { handleCheckout } from "./checkout-fixture.mjs";

const sessions = new Map();
let counters = { refresh: 0, refreshActive: 0, maxRefreshActive: 0 };
const user = (role = "traveler", forced = false) => ({
  id: "507f1f77bcf86cd799439011", fullName: "Test Traveler", email: `${role}@example.test`,
  phone: null, preferredCurrency: null, roles: [role], status: "active", mustChangePassword: forced,
});
const cookie = (name, value, expire = false) => `${name}=${value}; Path=/api; HttpOnly; SameSite=Strict; ${expire ? 'Max-Age=0' : 'Max-Age=3600'}`;
function setCookies(response, session, expire = false) {
  response.setHeader("Set-Cookie", [cookie("giu_session", session?.access ?? "", expire), cookie("giu_refresh", session?.refresh ?? "", expire)]);
}
function json(response, status, value) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(status === 204 ? undefined : JSON.stringify(value));
}
function fail(response, status, message, path) {
  json(response, status, { statusCode: status, error: "HTTP Error", message, path, timestamp: new Date().toISOString() });
}
function findSession(request) {
  const cookies = Object.fromEntries((request.headers.cookie ?? "").split(";").map((part) => part.trim().split("=")));
  return { cookies, session: [...sessions.values()].find((item) => item.refresh === cookies.giu_refresh) };
}
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
createServer(async (request, response) => {
  const path = new URL(request.url, "http://fixture.invalid").pathname;
  const { cookies, session } = findSession(request);
  if (await handleCheckout(request, response, session, cookies)) return;
  if (path === "/api/health/live") return json(response, 200, { status: "ok" });
  if (path === "/api/auth/login" && request.method === "POST") {
    let raw = "";
    for await (const part of request) raw += part;
    const body = JSON.parse(raw);
    if (body.email === "suspended@example.test") return fail(response, 401, "Account suspended", path);
    if (body.email === "locked@example.test") return fail(response, 429, "Account temporarily locked", path);
    if (body.password !== "ControlledFixture1") return fail(response, 401, "Invalid email or password", path);
    const role = ["admin", "hotel_moderator", "airline_moderator"].find((value) => body.email.startsWith(`${value}@`)) ?? "traveler";
    const newSession = { user: user(role, body.email === "forced@example.test"), access: randomBytes(32).toString("base64url"), refresh: `${randomBytes(32).toString("base64url")}.${randomBytes(32).toString("base64url")}`, expired: false };
    sessions.set(newSession.refresh, newSession);
    setCookies(response, newSession);
    return json(response, 200, { user: newSession.user });
  }
  if (path === "/api/auth/refresh" && request.method === "POST") {
    counters.refresh++;
    counters.refreshActive++;
    counters.maxRefreshActive = Math.max(counters.maxRefreshActive, counters.refreshActive);
    await delay(90);
    counters.refreshActive--;
    if (!session || session.failRefresh || session.refresh !== cookies.giu_refresh || sessions.get(cookies.giu_refresh) !== session) {
      if (session) sessions.delete(session.refresh); // A consumed refresh revokes its family, as NestJS does.
      setCookies(response, null, true);
      return fail(response, 401, "Authentication required", path);
    }
    sessions.delete(session.refresh);
    session.access = randomBytes(32).toString("base64url");
    session.refresh = `${randomBytes(32).toString("base64url")}.${randomBytes(32).toString("base64url")}`;
    session.expired = false;
    sessions.set(session.refresh, session);
    setCookies(response, session);
    return json(response, 200, { user: session.user });
  }
  if (path === "/api/auth/logout" && request.method === "POST") {
    if (session) sessions.delete(session.refresh);
    setCookies(response, null, true);
    return json(response, 204);
  }
  if (path === "/api/__fixture/stats") return json(response, 200, counters);
  if (path === "/api/__fixture/expire") {
    if (session) { session.expired = true; session.failRefresh = new URL(request.url, "http://fixture.invalid").searchParams.has("fail"); }
    counters = { refresh: 0, refreshActive: 0, maxRefreshActive: 0 };
    return json(response, 204);
  }
  if (path === "/api/__fixture/protected" || path === "/api/auth/me") {
    if (!session || session.expired || session.access !== cookies.giu_session) return fail(response, 401, "Authentication required", path);
    return json(response, 200, path.endsWith("/me") ? session.user : { ok: true });
  }
  if (path === "/api/__fixture/forbidden") return fail(response, 403, "Forbidden", path);
  return fail(response, 404, "Not found", path);
}).listen(4310, "127.0.0.1");
