import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";

const rows = readFileSync("../backend/data/reference/Airports.csv", "utf8").trim().split(/\r?\n/);
const [header, ...lines] = rows;
const columns = header.split(",");
const airports = [...lines.map(line => Object.fromEntries(line.split(",").map((v, i) => [columns[i], v]))),
  ...["AAA", "AAB", "AAC"].map(iata_code => ({ iata_code, name: "Synthetic fixture airport", city_id: "paris", country_code: "FR", time_zone: "Europe/Paris" }))];

test("flight airport picker reads all pages, displays Cairo zone, filters and keeps canonical IATA", async ({ page }) => {
  const pages: number[] = [];
  await page.route("**/api/airports?*", route => {
    const current = Number(new URL(route.request().url()).searchParams.get("page"));
    pages.push(current);
    return route.fulfill({ json: { data: airports.slice((current - 1) * 10, current * 10), meta: { page: current, limit: 10, total: airports.length, totalPages: Math.ceil(airports.length / 10) } } });
  });
  await page.goto("/flights");
  const from = page.getByRole("combobox", { name: "From", exact: true });
  await expect(from).toBeVisible();
  expect(pages).toEqual(Array.from({ length: Math.ceil(airports.length / 10) }, (_, i) => i + 1));
  await page.getByRole("searchbox", { name: "Filter choices (origin)" }).fill("Cairo");
  await expect(from.locator("option", { hasText: "Africa/Cairo" })).toHaveCount(1);
  await from.selectOption("CAI");
  await page.getByRole("searchbox", { name: "Filter choices (origin)" }).fill("no matching airport");
  await expect(from).toHaveValue("CAI");
  await expect(page.getByText("No airport matches your search.")).toBeVisible();
  await page.getByRole("combobox", { name: "To", exact: true }).selectOption("JFK");
  await page.getByLabel("Departure date").fill("2027-06-10");
  const request = page.waitForRequest(r => r.url().includes("/api/flights/search?"));
  await page.route("**/api/flights/search?*", r => r.fulfill({ json: { outbound: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }, inbound: null } }));
  await page.getByRole("button", { name: "Search flights" }).click();
  const q = new URL((await request).url()).searchParams;
  expect(q.get("departureAirportCode")).toBe("CAI");
  expect(q.get("arrivalAirportCode")).toBe("JFK");
});

test("flight price filters remain visible and are preserved when searching again", async ({ page }) => {
  const query = "departureAirportCode=CAI&arrivalAirportCode=JFK&departureDate=2027-06-10&passengers=1&children=0&infants=0&minPriceMinor=12500&maxPriceMinor=75000&sortBy=price&order=asc";
  await page.route("**/api/flights/search?*", route => route.fulfill({ json: {
    outbound: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }, inbound: null,
  } }));
  await page.goto(`/flights?${query}`);
  await expect(page.getByLabel("Minimum fare (USD)")).toHaveValue("125");
  await expect(page.getByLabel("Maximum fare (USD)")).toHaveValue("750");
  const request = page.waitForRequest(r => r.url().includes("/api/flights/search?") && new URL(r.url()).searchParams.get("minPriceMinor") === "12500");
  await page.getByRole("button", { name: "Search flights" }).click();
  const filters = new URL((await request).url()).searchParams;
  expect(filters.get("minPriceMinor")).toBe("12500");
  expect(filters.get("maxPriceMinor")).toBe("75000");
  await expect(page.getByText("Only future scheduled flights from active airlines", { exact: false })).toBeVisible();
});

test("hotel country changes clear the city; unseeded service can be retried without fabricated choices", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/countries?*", route => unavailable ? route.fulfill({ status: 503, json: { message: "Official reference data must be seeded before lookup" } }) : route.fulfill({ json: { data: [{ code: "EG", name: "Egypt", currency: "EGP" }, { code: "FR", name: "France", currency: "EUR" }], meta: { page: 1, limit: 10, total: 2, totalPages: 1 } } }));
  await page.route("**/api/cities?*", route => {
    const country = new URL(route.request().url()).searchParams.get("countryCode");
    const data = country === "EG" ? [{ city_id: "cairo", name: "Cairo", country_code: "EG" }] : country === "FR" ? [{ city_id: "paris", name: "Paris", country_code: "FR" }] : [];
    return route.fulfill({ json: { data, meta: { page: 1, limit: 10, total: data.length, totalPages: data.length ? 1 : 0 } } });
  });
  await page.goto("/hotels");
  const country = page.getByLabel("Country", { exact: true }), city = page.getByLabel("City", { exact: true });
  await expect(page.getByText("Official reference data must be seeded before lookup").first()).toBeVisible();
  await expect(country).toBeDisabled();
  unavailable = false;
  await page.getByRole("button", { name: "Retry country" }).click();
  await country.selectOption("EG");
  await city.selectOption("cairo");
  await country.selectOption("FR");
  await expect(city).toBeEnabled();
  await expect(city).toHaveValue("");
  await expect(city.locator("option[value=cairo]")).toHaveCount(0);
  await city.selectOption("paris");
  await expect(city).toHaveValue("paris");
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
