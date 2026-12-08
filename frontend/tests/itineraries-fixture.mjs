// Controlled HTTP behavior only: no real MongoDB, FX provider, media store or NestJS runtime.
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const csv = (name) => { const [header, ...rows] = readFileSync(`../backend/data/reference/${name}.csv`, "utf8").trim().split(/\r?\n/); const keys = header.split(","); return rows.map((row) => Object.fromEntries(row.split(",").map((v, i) => [keys[i], v]))); };
const countries = csv("Countries"), cities = csv("Cities"), attractions = csv("Attractions"), currencies = [...new Set(countries.map((c) => c.currency))].map((code) => ({ code }));
const categories = ["food", "accommodation", "in_city_transport", "activities", "intercity_transport"];
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=", "base64");
let active = false, rows = new Map(), sequence = 12000, failure = null, fx = "normal", calls = [];
const newId = () => (++sequence).toString(16).padStart(24, "0");
const json = (res, status, data) => { res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }); res.end(status === 204 ? undefined : JSON.stringify(data)); return true; };
const fail = (res, code, message) => json(res, code, { statusCode: code, error: "Controlled itinerary error", message });
const bucket = () => ({ totalByCurrency: {}, byCategory: Object.fromEntries(categories.map((c) => [c, {}])) });
const add = (b, cat, cost) => { b.totalByCurrency[cost.currency] = (b.totalByCurrency[cost.currency] ?? 0) + cost.amountMinor; b.byCategory[cat][cost.currency] = (b.byCategory[cat][cost.currency] ?? 0) + cost.amountMinor; };
const dayDate = (start, offset) => { const d = new Date(`${start}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + offset); return d.toISOString().slice(0, 10); };
function view(value) {
  const budgetSummary = { ...bucket(), byDay: [] }, cityGroups = [];
  const days = value.days.map((day, i) => {
    const date = dayDate(value.startDate, i), b = { ...bucket(), dayId: day.id, dayNumber: i + 1, date };
    for (const a of day.activities) if (a.cost) { add(b, "activities", a.cost); add(budgetSummary, "activities", a.cost); }
    for (const e of day.budgets) { add(b, e.category, e); add(budgetSummary, e.category, e); }
    for (const e of day.transportCosts) { add(b, "intercity_transport", e); add(budgetSummary, "intercity_transport", e); }
    budgetSummary.byDay.push(b);
    const cityName = cities.find((c) => c.city_id === day.cityId).name;
    let group = cityGroups.at(-1);
    if (!group || group.cityId !== day.cityId) { group = { cityId: day.cityId, cityName, firstDayNumber: i + 1, dayCount: 0, startDate: date, endDate: date, activityTotals: {}, budgetTotals: {} }; cityGroups.push(group); }
    group.dayCount++; group.endDate = date;
    for (const [code, amount] of Object.entries(b.totalByCurrency)) group.budgetTotals[code] = (group.budgetTotals[code] ?? 0) + amount;
    for (const a of day.activities) if (a.cost) group.activityTotals[a.cost.currency] = (group.activityTotals[a.cost.currency] ?? 0) + a.cost.amountMinor;
    return { ...day, dayNumber: i + 1, date, cityName, transportCosts: day.transportCosts.map((t) => ({ ...t, dayId: day.id })) };
  });
  return { ...value, days, cityGroups, budgetSummary };
}
function create(ownerId, title = "Synthetic journey") {
  return { id: newId(), ownerId, title, countryCodes: ["EG", "FR", "JP"], startDate: "2027-01-01", visibility: "private", revision: 0, createdAt: "2026-12-08T00:00:00.000Z", updatedAt: "2026-12-08T00:00:00.000Z", days: [] };
}
const day = (cityId = "cairo") => ({ id: newId(), cityId, notes: "", activities: [], budgets: [], transportCosts: [] });
const amountValid = (v) => Number.isSafeInteger(v.amountMinor) && v.amountMinor >= 0 && currencies.some((c) => c.code === v.currency);
async function multipart(req) { const parts = []; for await (const part of req) parts.push(part); const body = Buffer.concat(parts), start = body.indexOf("\r\n\r\n") + 4, end = body.lastIndexOf("\r\n--"); return body.subarray(start, end); }
function convert(summary, currency) {
  // Synthetic parity rates, not real FX data. Keep integer rounding inside this test server.
  const amount = (totals) => Number(Object.entries(totals).reduce((sum, [code, minor]) => { const source = code === "JPY" ? 1n : 100n, target = currency === "JPY" ? 1n : 100n; return sum + (BigInt(minor) * target * 2n + source) / (2n * source); }, 0n));
  const byDay = summary.byDay.map((d) => ({ dayId: d.dayId, dayNumber: d.dayNumber, date: d.date, totalMinor: amount(d.totalByCurrency), byCategory: Object.fromEntries(categories.map((c) => [c, amount(d.byCategory[c])])) }));
  return { currency, totalMinor: byDay.reduce((n, d) => n + d.totalMinor, 0), byCategory: Object.fromEntries(categories.map((c) => [c, byDay.reduce((n, d) => n + d.byCategory[c], 0)])), byDay, source: "FXRatesAPI", rateDate: "2026-12-07", fetchedAt: "2026-12-08T00:00:00.000Z", stale: fx === "stale" || fx === "fallback", fallback: fx === "fallback" };
}
export async function handleItineraries(req, res, ctx) {
  const url = new URL(req.url, "http://controlled.invalid"), path = url.pathname;
  if (path === "/api/__itineraries/seed") {
    const body = await ctx.bodyOf(req); active = true; rows = new Map(); sequence = 12000; failure = null; calls = []; fx = body.fx ?? "normal";
    if (ctx.session) ctx.session.user.preferredCurrency = body.currency ?? null;
    for (let i = 0; i < (body.count ?? 0); i++) { const value = create(ctx.session.user.id, `Synthetic journey ${i + 1}`); value.days = Array.from({ length: body.days ?? 0 }, () => day()); rows.set(value.id, value); }
    return json(res, 200, { id: [...rows.keys()][0] });
  }
  if (path === "/api/__itineraries/failure") { failure = await ctx.bodyOf(req); return json(res, 204); }
  if (path === "/api/__itineraries/fx") { fx = (await ctx.bodyOf(req)).mode; return json(res, 204); }
  if (path === "/api/__itineraries/stats") return json(res, 200, { calls });
  if (active && ["countries", "cities", "attractions", "currencies"].some((k) => path === `/api/${k}`)) {
    const kind = path.split("/").at(-1), q = url.searchParams;
    let data = { countries, cities, attractions, currencies }[kind];
    if (kind === "cities" && q.get("countryCode")) data = data.filter((c) => c.country_code === q.get("countryCode"));
    if (kind === "attractions" && q.get("cityId")) data = data.filter((c) => c.city_id === q.get("cityId"));
    const page = Number(q.get("page") ?? 1);
    return json(res, 200, { data: data.slice((page - 1) * 10, page * 10), meta: { page, limit: 10, total: data.length, totalPages: Math.ceil(data.length / 10) } });
  }
  if (!/^\/api\/(itineraries|activities|budgets|transport-costs)(\/|$)/.test(path)) return false;
  if (!ctx.session || ctx.session.expired || ctx.session.access !== ctx.cookies.giu_session) return fail(res, 401, "Authentication required");
  if (!ctx.session.user.roles.includes("traveler") || ctx.session.user.mustChangePassword) return fail(res, 403, "Traveler access required");
  const ownerId = ctx.session.user.id;
  if (failure && (!failure.match || (failure.exact ? path === failure.match : path.includes(failure.match)))) { const f = failure; failure = null; return fail(res, f.status, f.message ?? "Controlled service failure"); }
  const method = req.method; let body;
  if (["POST", "PATCH"].includes(method) && !path.endsWith("/images")) body = await ctx.bodyOf(req);
  calls.push({ path, method, ...(body && { body }) });
  if (path === "/api/itineraries") {
    if (method === "GET") { const data = [...rows.values()].filter((r) => r.ownerId === ownerId).map(view), page = Number(url.searchParams.get("page") ?? 1); return json(res, 200, { data: data.slice((page - 1) * 10, page * 10), meta: { page, limit: 10, total: data.length, totalPages: Math.ceil(data.length / 10) } }); }
    if (!body.title?.trim() || !body.countryCodes?.length) return fail(res, 400, "Invalid itinerary fields");
    const value = { ...create(ownerId), ...body }; rows.set(value.id, value); return json(res, 201, view(value));
  }
  const parts = path.split("/").slice(2), entityId = parts[1];
  let value = parts[0] === "itineraries" ? rows.get(entityId) : [...rows.values()].find((r) => r.days.some((d) => d.activities.some((a) => a.id === entityId) || d.budgets.some((b) => b.id === entityId) || d.transportCosts.some((t) => t.id === entityId)));
  if (!value || value.ownerId !== ownerId) return fail(res, 404, "Itinerary not found");
  const changed = (status = 200) => { value.revision++; value.updatedAt = "2026-12-08T01:00:00.000Z"; return json(res, status, view(value)); };
  if (parts[0] === "itineraries") {
    if (parts.length === 2) {
      if (method === "GET") return json(res, 200, view(value));
      if (method === "DELETE") { rows.delete(value.id); return json(res, 204); }
      if (body.countryCodes && value.days.some((d) => !body.countryCodes.includes(cities.find((c) => c.city_id === d.cityId).country_code))) return fail(res, 400, "Countries still used by days cannot be removed");
      Object.assign(value, body); return changed();
    }
    if (parts[2] === "budget-summary") {
      if (fx === "unavailable") return fail(res, 503, "FX unavailable");
      const summary = view(value).budgetSummary;
      return json(res, 200, { ...summary, ...(ctx.session.user.preferredCurrency && { converted: convert(summary, ctx.session.user.preferredCurrency) }) });
    }
    if (parts[2] === "days" && parts[3] === "reorder") {
      if (body.dayIds.length !== value.days.length || new Set(body.dayIds).size !== value.days.length || body.dayIds.some((id) => !value.days.some((d) => d.id === id))) return fail(res, 400, "Every day must occur exactly once");
      value.days = body.dayIds.map((id) => value.days.find((d) => d.id === id)); return changed();
    }
    if (parts[2] === "days" && parts.length === 3) {
      if (value.days.length >= 60) return fail(res, 409, "Sixty-day limit reached");
      const city = cities.find((c) => c.city_id === body.cityId); if (!city || !value.countryCodes.includes(city.country_code)) return fail(res, 400, "Select a city in the itinerary countries");
      value.days.push({ ...day(body.cityId), notes: body.notes ?? "" }); return changed(201);
    }
    if (parts[2] === "days") {
      const d = value.days.find((d) => d.id === parts[3]); if (!d) return fail(res, 404, "Day not found");
      if (parts.length === 4) {
        if (method === "DELETE") value.days = value.days.filter((a) => a.id !== d.id);
        else { const city = cities.find((c) => c.city_id === body.cityId); if (!city || !value.countryCodes.includes(city.country_code)) return fail(res, 400, "Invalid city"); d.cityId = body.cityId; d.notes = body.notes ?? ""; } return changed();
      }
      if (parts[4] === "activities") { d.activities.push({ id: newId(), name: body.name, description: body.description ?? "", ...(body.time && { time: body.time }), ...(body.cost && { cost: body.cost }), images: [] }); return changed(201); }
      if (parts[4] === "budgets") { if (!amountValid(body)) return fail(res, 400, "Invalid amount"); d.budgets.push({ id: newId(), ...body }); return changed(201); }
    }
    if (parts[2] === "transport-costs") { const d = value.days.find((d) => d.id === body.dayId); if (!d || !amountValid(body)) return fail(res, 400, "Invalid transport cost"); d.transportCosts.push({ id: newId(), ...body }); return changed(201); }
  }
  const d = value.days.find((d) => [...d.activities, ...d.budgets, ...d.transportCosts].some((e) => e.id === entityId));
  if (parts[0] === "activities") {
    const a = d.activities.find((a) => a.id === entityId);
    if (parts[2] === "images") {
      if (method === "GET") { if (!a.images.some((i) => i.id === parts[3])) return fail(res, 404, "Photo not found"); res.writeHead(200, { "Content-Type": "image/png", "Cache-Control": "no-store" }); res.end(png); return true; }
      if (method === "DELETE") { a.images = a.images.filter((i) => i.id !== parts[3]); return changed(); }
      if (a.images.length >= 5) return fail(res, 409, "Five-image limit reached");
      const image = await multipart(req); if (image.length > 5 * 1024 * 1024) return fail(res, 413, "Image too large"); if (image[0] !== 137 && image[0] !== 255) return fail(res, 400, "Invalid image");
      const imageId = `${randomUUID()}.png`; a.images.push({ id: imageId, url: `/api/activities/${a.id}/images/${imageId}` }); return changed(201);
    }
    if (method === "DELETE") d.activities = d.activities.filter((e) => e.id !== entityId);
    else { a.name = body.name; a.description = body.description ?? ""; if (body.time) a.time = body.time; else delete a.time; if (body.cost) a.cost = body.cost; else delete a.cost; } return changed();
  }
  const key = parts[0] === "budgets" ? "budgets" : "transportCosts", entry = d[key].find((e) => e.id === entityId);
  if (method === "DELETE") d[key] = d[key].filter((e) => e.id !== entityId);
  else { if (!amountValid(body)) return fail(res, 400, "Invalid amount"); if (key === "transportCosts" && body.dayId !== d.id) { const target = value.days.find((day) => day.id === body.dayId); if (!target) return fail(res, 400, "Invalid day"); d[key] = d[key].filter((e) => e.id !== entityId); target[key].push(entry); } Object.assign(entry, body); } return changed();
}
