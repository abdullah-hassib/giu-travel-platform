import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { ApiError } from "../src/lib/api/errors";
import { credentialError } from "../src/lib/admin/credential-errors";
import { accountAction, calendarDate, listPath, parseAccount, parseAccounts, parseBooking, parseModerator, usd, BOOKING_STATUSES } from "../src/lib/admin/contracts";
const id = "507f1f77bcf86cd799439011";
const account = { id, fullName: "Synthetic Traveler", email: "synthetic@example.test", roles: ["traveler"], status: "active", createdAt: null };

test("admin account projection excludes secrets and protects admin/deactivated targets", () => {
  expect(parseAccount({ ...account, passwordHash: "must-never-project", mustChangePassword: true })).toEqual(account);
  expect(accountAction(parseAccount(account))).toBe("suspend");
  expect(accountAction(parseAccount({ ...account, status: "suspended" }))).toBe("reactivate");
  expect(accountAction(parseAccount({ ...account, status: "deactivated" }))).toBeNull();
  expect(accountAction(parseAccount({ ...account, roles: ["traveler", "admin"] }))).toBeNull();
  expect(() => parseAccount({ ...account, roles: ["invented"] })).toThrow();
});
test("ten-row pages reject invalid metadata and malformed bookings before actions render", () => {
  const page = { data: [account], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } };
  expect(parseAccounts(page).meta.limit).toBe(10);
  expect(() => parseAccounts({ ...page, meta: { ...page.meta, limit: 20 } })).toThrow();
  expect(() => parseAccounts({ ...page, meta: { ...page.meta, totalPages: 2 } })).toThrow();
  const booking = { id, type: "flight", reference: null, user: { id, name: "Guest" }, provider: { id, name: "Provider" }, dates: { from: "2028-02-29", to: "2028-03-01" }, amountMinor: 12345, currency: "USD", status: "Confirmed", createdAt: null };
  expect(parseBooking(booking)).toEqual(booking); expect(usd(12345)).toBe("$123.45");
  for (const change of [{ currency: "EUR" }, { amountMinor: 12.5 }, { dates: { from: "2027-02-29", to: "2027-03-01" } }]) expect(() => parseBooking({ ...booking, ...change })).toThrow();
});
test("filters encode literal search and dates; unsupported fields and invalid pages are rejected", () => {
  const path = listPath("accounts", 2, { search: " A+B & name ", status: "active", role: "traveler" });
  const query = new URL(path, "https://controlled.invalid").searchParams;
  expect(Object.fromEntries(query)).toEqual({ page: "2", search: "A+B & name", status: "active", role: "traveler" });
  expect(() => listPath("accounts", 0, {})).toThrow(); expect(() => listPath("bookings", 1, { limit: "100" })).toThrow();
  expect(calendarDate("2028-02-29")).toBe(true); expect(calendarDate("2027-02-29")).toBe(false); expect(calendarDate("2027-02-30")).toBe(false);
});
test("moderator assignment must match role/type and force password change; error bodies cannot echo passwords", () => {
  const created = { id, fullName: "Test Moderator", email: "moderator@example.test", role: "airline_moderator", providerType: "airline", providerId: id, mustChangePassword: true };
  expect(parseModerator(created)).toEqual(created);
  expect(() => parseModerator({ ...created, providerType: "hotel" })).toThrow();
  expect(() => parseModerator({ ...created, mustChangePassword: false })).toThrow();
  for (const status of [400, 401, 403, 404, 409, 500, 503]) expect(credentialError(new ApiError(status, { message: "SensitiveEchoPassword1" }), "create")).not.toContain("SensitiveEchoPassword1");
});
test("frontend contracts correspond to actual administration DTOs and read-only combined list", () => {
  const dto = readFileSync("../backend/src/modules/administration/dto/admin-bookings.dto.ts", "utf8");
  const controller = readFileSync("../backend/src/modules/administration/administration.controller.ts", "utf8");
  const service = readFileSync("../backend/src/modules/administration/admin-bookings.service.ts", "utf8");
  const schema = readFileSync("../backend/src/modules/hotel-bookings/schemas/hotel-booking.schema.ts", "utf8");
  for (const status of BOOKING_STATUSES) expect(schema).toContain(`'${status}'`);
  for (const field of ["amountMinor", "dates", "provider", "user", "reference"]) expect(dto).toContain(field);
  for (const path of ["accounts", "accounts/:id/suspend", "accounts/:id/reactivate", "users/:id/reset-password", "moderators"]) expect(controller).toContain(`'${path}'`);
  expect(service).toContain("$unionWith"); expect(service).toContain("$limit: 10");
});
