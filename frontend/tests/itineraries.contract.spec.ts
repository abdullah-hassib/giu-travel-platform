import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { minorUnits, money, moneyInput } from "../src/lib/itineraries/money";
import { calendarDate, parseItinerary, parseItineraryPage, parseSummary, reordered, summaryMatches, CATEGORIES } from "../src/lib/itineraries/contracts";
import { createApiClient, type TransportDependencies } from "../src/lib/api/client";
import { references } from "../src/lib/itineraries/references";
import { validateImage } from "../src/lib/itineraries/images";
const id = "507f1f77bcf86cd799439011";
const categories = () => Object.fromEntries([...CATEGORIES, "intercity_transport"].map((c) => [c, {}]));
const native = { totalByCurrency: {}, byCategory: categories(), byDay: [] };
const value = { id, ownerId: id, title: "Controlled journey", countryCodes: ["EG"], startDate: "2027-01-01", visibility: "private", revision: 0, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z", days: [], cityGroups: [], budgetSummary: native };

test("money uses exact integer arithmetic, zero-decimal JPY and safe upper bounds", () => {
  expect(minorUnits("0.29", "EUR", ["EUR"])).toBe(29); expect(minorUnits("0", "JPY", ["JPY"])).toBe(0);
  expect(minorUnits("123", "JPY", ["JPY"])).toBe(123); expect(minorUnits("90071992547409.91", "EUR", ["EUR"])).toBe(Number.MAX_SAFE_INTEGER);
  expect(money(Number.MAX_SAFE_INTEGER, "EUR")).toBe("90,071,992,547,409.91 EUR"); expect(moneyInput(123, "JPY")).toBe("123");
  for (const [raw, currency] of [["1.5", "JPY"], ["1.001", "EUR"], ["-1", "EUR"], ["1e3", "EUR"], ["90071992547409.92", "EUR"]]) expect(() => minorUnits(raw, currency, [currency])).toThrow();
  expect(() => minorUnits("1", "USD", ["EUR"])).toThrow();
});
test("owned itinerary parsers discard unknown fields and reject foreign owners/private image URLs", () => {
  expect(parseItinerary({ ...value, secret: "never-project" }, id)).toEqual(value);
  expect(() => parseItinerary(value, "507f1f77bcf86cd799439012")).toThrow();
  const day = { id, dayNumber: 1, date: "2027-01-01", cityId: "cairo", cityName: "Cairo", notes: "", budgets: [], transportCosts: [], activities: [{ id, name: "Photo", description: "", images: [{ id: "12345678-1234-1234-1234-123456789abc.png", url: "https://foreign.test/private.png" }] }] };
  expect(() => parseItinerary({ ...value, days: [day] }, id)).toThrow();
  expect(() => parseItineraryPage({ data: [value], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } }, id)).toThrow();
});
test("reordering preserves every current server ID exactly once and calendar validation is strict", () => {
  expect(reordered(["a", "b", "c"], "b", -1)).toEqual(["b", "a", "c"]);
  expect(() => reordered(["a", "a"], "a", 1)).toThrow(); expect(() => reordered(["a"], "a", 1)).toThrow();
  expect(calendarDate("2028-02-29")).toBe(true); expect(calendarDate("2027-02-29")).toBe(false);
});
test("summary requires native categories and real FX flags/metadata instead of invented conversion", () => {
  const converted = { currency: "EUR", totalMinor: 0, byCategory: Object.fromEntries(Object.keys(categories()).map((c) => [c, 0])), byDay: [], source: "FXRatesAPI", rateDate: "2026-12-07", fetchedAt: "2026-12-08T00:00:00Z", stale: true, fallback: true };
  expect(parseSummary({ ...native, converted }).converted).toEqual(converted);
  expect(() => parseSummary({ ...native, converted: { ...converted, source: "invented" } })).toThrow();
  expect(() => parseSummary({ ...native, totalByCurrency: { EUR: 1.5 } })).toThrow();
  expect(summaryMatches(parseSummary(native), parseItinerary(value, id))).toBe(true);
  expect(summaryMatches(parseSummary({ ...native, totalByCurrency: { EUR: 100 } }), parseItinerary(value, id))).toBe(false);
});
test("private binary reads retain one 401 refresh, no-store cookies and safe 403 behavior", async () => {
  const calls: RequestInit[] = []; const responses = [new Response('{"message":"expired"}', { status: 401 }), new Response('{}'), new Response(new Uint8Array([137, 80, 78, 71]), { headers: { "Content-Type": "image/png" } }), new Response('{"message":"forbidden"}', { status: 403 })];
  const deps: TransportDependencies = { fetch: async (_url, init) => { calls.push(init!); return responses.shift()!; }, lock: (work) => work(), canRefresh: () => true, notify: () => undefined };
  const api = createApiClient(deps); const blob = await api.request<Blob>("/activities/id/images/file.png", { responseType: "blob" });
  expect(blob.type).toBe("image/png"); expect(blob.size).toBe(4); expect(calls).toHaveLength(3); expect(calls[0]).toMatchObject({ credentials: "same-origin", cache: "no-store" });
  await expect(api.request("/activities/id/images/file.png", { responseType: "blob" })).rejects.toMatchObject({ status: 403 }); expect(calls).toHaveLength(4);
});
test("reference adapters follow all ten-row pages, exact country/city filters and real identifier fields", async () => {
  const original = globalThis.fetch, seen: string[] = [];
  const ids = ["cairo", ...Array.from({ length: 9 }, (_, i) => `synthetic_${i}`), "another"];
  globalThis.fetch = async (input) => { const url = new URL(String(input), "https://controlled.invalid"); seen.push(url.search); const page = Number(url.searchParams.get("page")); return new Response(JSON.stringify({ data: ids.slice((page - 1) * 10, page * 10).map(city_id => ({ city_id, name: city_id, country_code: "EG" })), meta: { page, limit: 10, total: 11, totalPages: 2 } })); };
  try { expect((await references("cities", { countryCode: "EG" })).map((r) => r.id)).toEqual(ids); expect(seen).toEqual(["?page=1&countryCode=EG", "?page=2&countryCode=EG"]); }
  finally { globalThis.fetch = original; }
});
test("image preflight checks actual signature, nonempty bytes and the five-megabyte boundary", async () => {
  await expect(validateImage(new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "a.png"))).resolves.toBeUndefined();
  await expect(validateImage(new File(["not an image"], "pretend.jpg", { type: "image/jpeg" }))).rejects.toThrow("actual JPG");
  await expect(validateImage(new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.png"))).rejects.toThrow("5 MB");
});
test("H5 contracts remain grounded in current Nest DTOs/controllers and the official reference snapshot", () => {
  const itinerary = readFileSync("../backend/src/modules/itineraries/dto/itinerary.dto.ts", "utf8"), budget = readFileSync("../backend/src/modules/budgeting/dto/budget.dto.ts", "utf8"), controller = readFileSync("../backend/src/modules/budgeting/budgeting.controller.ts", "utf8");
  for (const field of ["title", "countryCodes", "startDate", "dayIds", "cityId", "amountMinor"]) expect(itinerary).toContain(field);
  for (const field of ["fromCityId", "toCityId", "mode", "dayId"]) expect(budget).toContain(field);
  expect(controller).toContain("request.authUser.preferredCurrency"); expect(itinerary).toContain("@ArrayMaxSize(60)");
  expect(readFileSync("../backend/data/reference/Countries.csv", "utf8")).toContain("JP,Japan,JPY");
});
