import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { validEmail, validName, validPassword, validPhone } from "../src/lib/accounts/validation";
import { loadCurrencyCodes } from "../src/lib/accounts/currencies";
import { createApiClient } from "../src/lib/api/client";

test("registration limits preserve backend Unicode, trim, letter and digit semantics", () => {
  expect(validName(" A ")).toBe(false); expect(validName(" AB ")).toBe(true);
  expect(validName("界".repeat(100))).toBe(true); expect(validName("界".repeat(101))).toBe(false);
  expect(validPassword("a123456")).toBe(false); expect(validPassword("a1234567")).toBe(true);
  expect(validPassword("a1" + "x".repeat(126))).toBe(true); expect(validPassword("a1" + "x".repeat(127))).toBe(false);
  expect(validPassword("界界界界界界界1")).toBe(true);
  expect(validPassword("abcdefgh")).toBe(false); expect(validPassword("12345678")).toBe(false);
  expect(validEmail("traveler@example.com")).toBe(true); expect(validEmail("broken@localhost")).toBe(false);
});
test("phone validation matches backend international parser and permits clearing", () => {
  expect(validPhone("")).toBe(true); expect(validPhone("  ")).toBe(true);
  expect(validPhone(" +201001234567 ")).toBe(true); expect(validPhone("+442079460018")).toBe(true);
  expect(validPhone("01001234567")).toBe(false); expect(validPhone("+20123")).toBe(false);
});
test("credential-check 401 can bypass refresh without ending an existing identity", async () => {
  let requests = 0; let refreshes = 0; let notifications = 0;
  const client = createApiClient({ fetch: async (url) => { requests++; if (String(url).endsWith("/refresh")) refreshes++; return new Response('{"message":"Current password is incorrect"}', { status: 401 }); }, lock: (work) => work(), canRefresh: () => true, notify: () => { notifications++; } });
  await expect(client.request("/auth/change-password", { method: "PATCH", retryUnauthorized: false, json: { currentPassword: "Synthetic1", newPassword: "Synthetic2" } })).rejects.toMatchObject({ status: 401 });
  expect({ requests, refreshes, notifications }).toEqual({ requests: 1, refreshes: 0, notifications: 0 });
});
test("currency fallback follows API pagination and never fabricates options", async () => {
  const original = globalThis.fetch; const calls: string[] = [];
  const codes = ["EUR", "USD", "JPY", "GBP", "AUD", "CAD", "NZD", "CHF", "SEK", "NOK", "EGP"];
  try {
    globalThis.fetch = async (input) => { calls.push(String(input)); const page = calls.length; return new Response(JSON.stringify({ data: codes.slice((page - 1) * 10, page * 10).map(code => ({ code })), meta: { page, limit: 10, total: 11, totalPages: 2 } })); };
    expect(await loadCurrencyCodes()).toEqual(codes);
    expect(calls).toEqual(["/api/currencies?page=1", "/api/currencies?page=2"]);
    globalThis.fetch = async () => new Response('{"data":[{"code":"not-a-code"}],"meta":{"page":1,"limit":10,"total":1,"totalPages":1}}');
    await expect(loadCurrencyCodes()).rejects.toThrow("Official reference data could not be read");
  } finally { globalThis.fetch = original; }
});
test("account request/validation assumptions remain anchored to backend DTOs and Swagger", () => {
  const auth = readFileSync("../backend/src/modules/auth/dto/auth.dto.ts", "utf8");
  const controller = readFileSync("../backend/src/modules/auth/auth.controller.ts", "utf8");
  const profile = readFileSync("../backend/src/modules/users/dto/update-profile.dto.ts", "utf8");
  const references = readFileSync("../backend/src/modules/reference-data/reference.dto.ts", "utf8");
  expect(auth).toContain("@Length(2, 100)"); expect(auth).toContain("@MinLength(8)"); expect(auth).toContain("@MaxLength(128)"); expect(auth).toContain("termsAccepted!: boolean");
  expect(controller).toContain("return this.auth.register(dto)"); expect(controller).toContain("@Patch('change-password')");
  expect(profile).toContain("@IsPhoneNumber()"); expect(profile).toContain("phone?: string | null"); expect(profile).toContain("@IsIn(CURRENCIES)");
  expect(references).toContain("code!: string"); expect(references).toContain("limit!: number");
});
