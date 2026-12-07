import { test, expect } from "@playwright/test";
import { createApiClient, apiPath, type TransportDependencies } from "../src/lib/api/client";
import { ApiError } from "../src/lib/api/errors";
import { roleHome, safeReturnUrl } from "../src/lib/auth/routes";
import { parseUser, USER_ROLES, USER_STATUSES } from "../src/lib/api/contracts";
import { readFileSync } from "node:fs";

const identity = { id: "id", email: "user@example.test", fullName: "Test", phone: null, preferredCurrency: null, roles: ["traveler"], status: "active" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
function harness(responses: Array<Response | Error>, refresh = true) {
  const calls: Array<{ path: string; init?: RequestInit }> = [];
  const events: string[] = [];
  let queue: Promise<unknown> = Promise.resolve();
  const deps: TransportDependencies = {
    fetch: async (input, init) => {
      calls.push({ path: String(input), init });
      const response = responses.shift();
      if (response instanceof Error) throw response;
      if (!response) throw new Error("Unexpected call.");
      return response;
    },
    lock: <T>(work: () => Promise<T>) => { const result = queue.then(work, work); queue = result.catch(() => undefined); return result; },
    canRefresh: () => refresh,
    notify: (event) => { events.push(event); if (event !== "changed") refresh = false; },
  };
  return { api: createApiClient(deps), calls, events };
}

test("401 refreshes once, sends cookies, bypasses cache and retries original request once", async () => {
  const h = harness([json({}, 401), json({ user: identity }), json({ ok: true })]);
  expect(await h.api.request("/resource?filter=one")).toEqual({ ok: true });
  expect(h.calls.map((call) => call.path)).toEqual(["/api/resource?filter=one", "/api/auth/refresh", "/api/resource?filter=one"]);
  for (const call of h.calls) expect(call.init).toMatchObject({ credentials: "same-origin", cache: "no-store", redirect: "error" });
});
test("403 never refreshes", async () => {
  const h = harness([json({ message: "Forbidden" }, 403)]);
  await expect(h.api.request("/admin/accounts")).rejects.toMatchObject({ status: 403 });
  expect(h.calls).toHaveLength(1);
});
test("retry 401 stops, invalidates UX identity and cannot loop", async () => {
  const h = harness([json({}, 401), json({ user: identity }), json({}, 401)]);
  await expect(h.api.request("/resource")).rejects.toBeInstanceOf(ApiError);
  expect(h.calls).toHaveLength(3);
  expect(h.events).toEqual(["expired"]);
});
test("failed refresh stops queued retries and requires login", async () => {
  const h = harness([json({}, 401), json({}, 401), json({}, 401)]);
  const outcomes = await Promise.allSettled([h.api.request("/one"), h.api.request("/two")]);
  expect(outcomes.every((outcome) => outcome.status === "rejected")).toBe(true);
  expect(h.calls.filter((call) => call.path === "/api/auth/refresh")).toHaveLength(1);
});
test("lost refresh response fails closed without a blind retry", async () => {
  const h = harness([json({}, 401), new Error("lost"), json({}, 401)]);
  await expect(h.api.request("/one")).rejects.toMatchObject({ status: 0 });
  await expect(h.api.request("/two")).rejects.toMatchObject({ status: 401 });
  expect(h.calls.filter((call) => call.path.endsWith("/refresh"))).toHaveLength(1);
  expect(h.events[0]).toBe("uncertain");
});
test("refresh 5xx is not retried and does not claim an expired credential", async () => {
  const h = harness([json({}, 401), json({}, 503)]);
  await expect(h.api.request("/one")).rejects.toMatchObject({ status: 503 });
  expect(h.events).toEqual(["uncertain"]);
  expect(h.calls).toHaveLength(2);
});
test("a browser without cross-tab locks does not attempt automatic refresh", async () => {
  const h = harness([json({}, 401)], false);
  await expect(h.api.request("/auth/me")).rejects.toMatchObject({ status: 401 });
  expect(h.calls).toHaveLength(1);
});
test("public, login, logout and refresh failures cannot recursively refresh", async () => {
  for (const path of ["/auth/login", "/auth/logout", "/auth/refresh", "/public"]) {
    const h = harness([json({}, 401)]);
    await expect(h.api.request(path, { method: "POST", access: path === "/public" ? "public" : "session" })).rejects.toMatchObject({ status: 401 });
    expect(h.calls).toHaveLength(1);
  }
});
test("JSON, 204, validation list and non-JSON proxy errors are handled safely", async () => {
  const h = harness([new Response(null, { status: 204 }), json({ message: ["email must be valid", "password required"] }, 400), new Response("<html>bad gateway</html>", { status: 502 })]);
  expect(await h.api.request("/thing", { method: "DELETE" })).toBeUndefined();
  await expect(h.api.request("/thing", { method: "POST", json: { title: "test" } })).rejects.toMatchObject({ messages: ["email must be valid", "password required"] });
  expect(h.calls[1].init?.body).toBe('{"title":"test"}');
  await expect(h.api.request("/thing")).rejects.toMatchObject({ message: "The service is unavailable. Please try again shortly." });
});
test("private PDF downloads preserve session refresh and reject non-PDF success responses", async () => {
  const h = harness([
    json({}, 401),
    json({ user: identity }),
    new Response("%PDF-1.4", { headers: { "Content-Type": "application/pdf" } }),
    new Response("<html>Proxy page</html>", { headers: { "Content-Type": "text/html" } }),
    json({ message: "Booking not found" }, 404),
  ]);
  const ticket = "/flight-bookings/id/e-ticket";
  expect(await (await h.api.downloadPdf(ticket)).text()).toBe("%PDF-1.4");
  expect(h.calls.slice(0, 3).map(({ init }) => new Headers(init?.headers).get("accept")))
    .toEqual(["application/pdf", "application/json", "application/pdf"]);
  for (const { init } of h.calls) expect(init).toMatchObject({ credentials: "same-origin", cache: "no-store", redirect: "error" });
  await expect(h.api.downloadPdf(ticket)).rejects.toMatchObject({ status: 502 });
  await expect(h.api.downloadPdf(ticket)).rejects.toMatchObject({ status: 404 });
  expect(h.calls).toHaveLength(5);
});
test("private CSV downloads preserve UTF-8 bytes and reject a denied export", async () => {
  const content = "\uFEFFbookingReference,passengerName\r\nSAMPLE,Amélie\r\n";
  const h = harness([
    new Response(content, { headers: { "Content-Type": "text/csv; charset=utf-8" } }),
    json({ message: "Forbidden" }, 403),
  ]);
  const path = "/flights/id/passengers/export";
  const csv = await h.api.downloadCsv(path);
  expect(new Uint8Array(await csv.arrayBuffer())).toEqual(new TextEncoder().encode(content));
  expect(h.calls[0].init).toMatchObject({ credentials: "same-origin", cache: "no-store", headers: { Accept: "text/csv" } });
  await expect(h.api.downloadCsv(path)).rejects.toMatchObject({ status: 403 });
  expect(h.calls).toHaveLength(2);
});
test("external, traversal and protocol-relative API paths are rejected", () => {
  for (const path of ["https://evil.test", "//evil.test", "/../outside", "/%2e%2e/outside", "/api/auth/me", "/\\evil", "/resource#fragment", "/%2f%2fevil.test"]) expect(() => apiPath(path)).toThrow();
  expect(apiPath("/auth/me?x=1")).toBe("/api/auth/me?x=1");
});
test("safe internal return preserves query/hash and rejects redirect/loop tricks", () => {
  expect(safeReturnUrl("/my?tab=bookings#latest")).toBe("/my?tab=bookings#latest");
  for (const path of ["https://evil.test", "//evil.test", "/\\evil.test", "/%2f%2fevil.test", "/%255c%255cevil.test", "/login?returnTo=/admin", "/api/auth/logout", "/_next/data", "/a/../api/auth/me", "/%61pi/auth/me", "/bad%0apath", "javascript:alert(1)"]) expect(safeReturnUrl(path, "/my")).toBe("/my");
});
test("identity contract matches real backend fields/enums and never accepts unknown roles", () => {
  const schema = readFileSync("../backend/src/modules/users/schemas/user.schema.ts", "utf8");
  const dto = readFileSync("../backend/src/modules/auth/dto/auth.dto.ts", "utf8").split("export class AuthResponseDto")[0];
  const codes = (name: string) => [...(schema.match(new RegExp(`export const ${name} = \\[([^\\]]+)\\]`))?.[1] ?? "").matchAll(/'([^']+)'/g)].map((match) => match[1]);
  expect([...USER_ROLES]).toEqual(codes("USER_ROLES"));
  expect([...USER_STATUSES]).toEqual(codes("USER_STATUSES"));
  for (const field of ["id", "email", "fullName", "phone", "preferredCurrency", "roles", "status", "mustChangePassword"]) expect(dto).toContain(`${field}${field === "mustChangePassword" ? "?" : "!"}:`);
  expect(() => parseUser({ ...identity, roles: ["moderator"] })).toThrow();
  expect(parseUser({ ...identity, token: "must not project", passwordHash: "must not project" })).toEqual({ ...identity, mustChangePassword: false });
});
test("role homes use real backend roles; forced-password sessions cannot enter workspaces", () => {
  const expected = ["/my", "/admin", "/moderator/airline", "/moderator/hotel"];
  USER_ROLES.forEach((role, index) => expect(roleHome(parseUser({ ...identity, roles: [role] }))).toBe(expected[index]));
  expect(roleHome(parseUser({ ...identity, roles: ["admin", "traveler"] }))).toBe("/admin");
  expect(roleHome(parseUser({ ...identity, mustChangePassword: true }))).toBe("/account/password");
});
