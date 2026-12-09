// Synthetic HTTP contract server, never shipped as an application API.
// Cookie flags/paths, envelopes and role codes mirror the inspected NestJS source.
import { createServer } from "node:http";
import { createHash, randomBytes } from "node:crypto";
import isEmail from "validator/lib/isEmail.js";
import isLength from "validator/lib/isLength.js";
import { parsePhoneNumber } from "libphonenumber-js/max";
import { handleAdmin } from "./admin-fixture.mjs";
import { handleItineraries } from "./itineraries-fixture.mjs";
import { handleCheckout } from "./checkout-fixture.mjs";
import { handleMk, handleMkReferences } from "./mk-fixture.mjs";

const sessions = new Map();
const accounts = new Map();
const hash = (value) => createHash("sha256").update(value).digest("hex"); // Synthetic credentials only; not a production password implementation.
const codes = ["EGP", "EUR", "USD"]; // Controlled fixture response, never application options.
const passwordValid = (value) => typeof value === "string" && isLength(value, { min: 8, max: 128 }) && /^(?=.*\p{L})(?=.*\d)[\s\S]*$/u.test(value);
function phoneValid(value) { try { return value === null || parsePhoneNumber(value).isValid(); } catch { return false; } }
async function bodyOf(request) { let raw = ""; for await (const part of request) raw += part; return JSON.parse(raw); }
function revoke(account) { for (const [key, item] of sessions) if (item.user.id === account.user.id) sessions.delete(key); }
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
  if (await handleMk(request, response, { session, cookies })) return; // MK paths only; unknown bookings fall through
  if (await handleCheckout(request, response, session, cookies)) return;
  if (await handleAdmin(request, response, { session, cookies, accounts, hash, revoke, passwordValid, bodyOf })) return;
  if (await handleItineraries(request, response, { session, cookies, bodyOf })) return;
  if (handleMkReferences(request, response)) return;
  if (path === "/api/health/live") return json(response, 200, { status: "ok" });
  if (path === "/api/currencies") return json(response, 200, { data: codes.map((code) => ({ code })), meta: { page: 1, limit: 10, total: codes.length, totalPages: 1 } });
  if (path === "/api/auth/register" && request.method === "POST") {
    const body = await bodyOf(request);
    const messages = [];
    if (typeof body.fullName !== "string" || !isLength(body.fullName.trim(), { min: 2, max: 100 })) messages.push("fullName must be between 2 and 100 characters");
    if (typeof body.email !== "string" || !isEmail(body.email.trim())) messages.push("email must be an email");
    if (!passwordValid(body.password)) messages.push("password must contain a letter and digit and have 8–128 characters");
    if (body.termsAccepted !== true) messages.push("Terms and privacy policy must be accepted");
    if (Object.keys(body).some((key) => !["fullName", "email", "password", "termsAccepted"].includes(key))) messages.push("Unsupported registration field");
    if (messages.length) return fail(response, 400, messages, path);
    const email = body.email.trim().toLowerCase();
    if (email === "duplicate@example.test" || accounts.has(email)) return fail(response, 409, "Email is already registered", path);
    const account = { user: { ...user(), id: randomBytes(12).toString("hex"), fullName: body.fullName.trim(), email }, passwordHash: hash(body.password), failed: 0 };
    accounts.set(email, account);
    return json(response, 201, account.user); // No Set-Cookie, exactly as RegisterDto/AuthController.
  }
  if (path === "/api/auth/login" && request.method === "POST") {
    const body = await bodyOf(request);
    if (body.email === "suspended@example.test") return fail(response, 401, "Account suspended", path);
    if (body.email === "locked@example.test") return fail(response, 429, "Account temporarily locked", path);
    const role = ["admin", "hotel_moderator", "airline_moderator"].find((value) => body.email.startsWith(`${value}@`)) ?? "traveler";
    let account = accounts.get(body.email);
    if (!account) {
      account = { user: { ...user(role, body.email === "forced@example.test" || body.email.includes("forced-")), id: randomBytes(12).toString("hex"), email: body.email }, passwordHash: hash("ControlledFixture1"), failed: 0 };
      accounts.set(body.email, account);
    }
    if (account.user.status !== "active") return fail(response, 401, "Invalid email or password", path);
    if (account.lockedUntil > Date.now()) return fail(response, 429, "Account temporarily locked", path);
    if (hash(body.password) !== account.passwordHash) {
      account.failed++;
      if (account.failed >= 5) { account.lockedUntil = Date.now() + 15 * 60_000; return fail(response, 429, "Account temporarily locked", path); }
      return fail(response, 401, "Invalid email or password", path);
    }
    account.failed = 0;
    const newSession = { user: account.user, access: randomBytes(32).toString("base64url"), refresh: `${randomBytes(32).toString("base64url")}.${randomBytes(32).toString("base64url")}`, expired: false };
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
  if (path === "/api/auth/change-password" || path === "/api/users/me") {
    if (!session || session.expired || session.access !== cookies.giu_session) return fail(response, 401, "Authentication required", path);
    const account = accounts.get(session.user.email);
    if (path === "/api/auth/change-password" && request.method === "PATCH") {
      const body = await bodyOf(request);
      if (Object.keys(body).some((key) => !["currentPassword", "newPassword"].includes(key))) return fail(response, 400, "Unsupported field", path);
      if (!passwordValid(body.newPassword)) return fail(response, 400, ["newPassword must contain a letter and digit and have 8–128 characters"], path);
      if (hash(body.currentPassword) !== account.passwordHash) return fail(response, 401, "Current password is incorrect", path);
      if (account.user.mustChangePassword && body.currentPassword === body.newPassword) return fail(response, 400, "Choose a password different from the temporary password", path);
      account.passwordHash = hash(body.newPassword); account.user.mustChangePassword = false;
      revoke(account); setCookies(response, null, true); return json(response, 204);
    }
    if (session.user.mustChangePassword) return fail(response, 403, "Password change required", path);
    if (request.method === "GET") return json(response, 200, account.user);
    if (request.method === "PATCH") {
      const body = await bodyOf(request);
      const errors = [];
      if (body.fullName !== undefined && (typeof body.fullName !== "string" || !isLength(body.fullName.trim(), { min: 2, max: 100 }))) errors.push("fullName must be between 2 and 100 characters");
      if (body.phone !== undefined && !phoneValid(body.phone === null ? null : body.phone.trim())) errors.push("phone must be a valid phone number");
      if (body.preferredCurrency !== undefined && !codes.includes(body.preferredCurrency)) errors.push("preferredCurrency must be a supported currency");
      if (Object.keys(body).some((key) => !["fullName", "phone", "preferredCurrency"].includes(key))) errors.push("Unsupported field");
      if (errors.length) return fail(response, 400, errors, path);
      if (body.fullName !== undefined) account.user.fullName = body.fullName.trim();
      if (body.phone !== undefined) account.user.phone = body.phone;
      if (body.preferredCurrency !== undefined) account.user.preferredCurrency = body.preferredCurrency;
      return json(response, 200, account.user);
    }
    if (request.method === "DELETE") {
      if (account.user.email.startsWith("booked@")) return fail(response, 409, "Cancel upcoming Confirmed bookings before deactivating your account", path);
      account.user.status = "deactivated"; revoke(account); setCookies(response, null, true); return json(response, 204);
    }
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
