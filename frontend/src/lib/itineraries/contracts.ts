import type { PageResult } from "../api/contracts";
export const CATEGORIES = ["food", "accommodation", "in_city_transport", "activities"] as const;
export const SUMMARY_CATEGORIES = [...CATEGORIES, "intercity_transport"] as const;
export type Category = (typeof CATEGORIES)[number];
export type SummaryCategory = (typeof SUMMARY_CATEGORIES)[number];
export const CATEGORY_LABELS: Record<SummaryCategory, string> = { food: "Food", accommodation: "Accommodation", in_city_transport: "In-city transport", activities: "Activities", intercity_transport: "Intercity transport" };
export interface Cost { amountMinor: number; currency: string }
export interface Budget extends Cost { id: string; category: Category }
export interface Transport extends Cost { id: string; dayId: string; fromCityId: string; toCityId: string; mode: string }
export interface Activity { id: string; name: string; description: string; time?: string; cost?: Cost; images: { id: string; url: string }[] }
export interface Day { id: string; dayNumber: number; date: string; cityId: string; cityName: string; notes: string; activities: Activity[]; budgets: Budget[]; transportCosts: Transport[] }
export type Totals = Record<string, number>;
export interface Bucket { totalByCurrency: Totals; byCategory: Record<SummaryCategory, Totals> }
export interface NativeSummary extends Bucket { byDay: (Bucket & { dayId: string; dayNumber: number; date: string })[] }
export interface Converted { currency: string; totalMinor: number; byCategory: Record<SummaryCategory, number>; byDay: { dayId: string; dayNumber: number; date: string; totalMinor: number; byCategory: Record<SummaryCategory, number> }[]; source: "FXRatesAPI"; rateDate: string; fetchedAt: string; stale: boolean; fallback: boolean }
export interface Summary extends NativeSummary { converted?: Converted }
export interface Attribution { itineraryId: string; authorId: string; authorName: string }
export interface Itinerary { id: string; ownerId: string; title: string; countryCodes: string[]; startDate: string; visibility: "private" | "public"; revision: number; createdAt: string; updatedAt: string; days: Day[]; cityGroups: { cityId: string; cityName: string; firstDayNumber: number; dayCount: number; startDate: string; endDate: string; activityTotals: Totals; budgetTotals: Totals }[]; budgetSummary: NativeSummary; clonedFrom?: Attribution }
export type PublicItinerary = Omit<Itinerary, "ownerId"> & { visibility: "public"; author: { id: string; name: string } };
export const isId = (v: string): boolean => /^[a-f\d]{24}$/i.test(v);
export const calendarDate = (v: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(v) && Number.isFinite(Date.parse(`${v}T00:00:00Z`)) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
const fail = (): never => { throw new Error("The service returned unsupported itinerary data. Reload before continuing."); };
const obj = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : fail();
const str = (v: unknown): string => typeof v === "string" ? v : fail();
const id = (v: unknown): string => typeof v === "string" && isId(v) ? v.toLowerCase() : fail();
const num = (v: unknown): number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : fail();
const date = (v: unknown): string => typeof v === "string" && calendarDate(v) ? v : fail();
const stamp = (v: unknown): string => typeof v === "string" && Number.isFinite(Date.parse(v)) ? v : fail();
const list = <T>(v: unknown, parse: (v: unknown) => T): T[] => Array.isArray(v) ? v.map(parse) : fail();
const currency = (v: unknown): string => typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : fail();
function totals(v: unknown): Totals { return Object.fromEntries(Object.entries(obj(v)).map(([code, amount]) => [currency(code), num(amount)])); }
function bucket(v: unknown): Bucket { const o = obj(v), categories = obj(o.byCategory); return { totalByCurrency: totals(o.totalByCurrency), byCategory: Object.fromEntries(SUMMARY_CATEGORIES.map((key) => [key, totals(categories[key])])) as Bucket["byCategory"] }; }
export function parseSummary(v: unknown): Summary {
  const o = obj(v); const native = { ...bucket(o), byDay: list(o.byDay, (value) => { const d = obj(value); return { ...bucket(d), dayId: id(d.dayId), dayNumber: num(d.dayNumber), date: date(d.date) }; }) };
  if (o.converted === undefined) return native;
  const c = obj(o.converted);
  const cats = (v: unknown) => { const d = obj(v); return Object.fromEntries(SUMMARY_CATEGORIES.map((key) => [key, num(d[key])])) as Converted["byCategory"]; };
  if (c.source !== "FXRatesAPI" || typeof c.stale !== "boolean" || typeof c.fallback !== "boolean") return fail();
  return { ...native, converted: { currency: currency(c.currency), totalMinor: num(c.totalMinor), byCategory: cats(c.byCategory), byDay: list(c.byDay, (value) => { const d = obj(value); return { dayId: id(d.dayId), dayNumber: num(d.dayNumber), date: date(d.date), totalMinor: num(d.totalMinor), byCategory: cats(d.byCategory) }; }), source: c.source, rateDate: date(c.rateDate), fetchedAt: stamp(c.fetchedAt), stale: c.stale, fallback: c.fallback } };
}
function cost(v: unknown): Cost { const o = obj(v); return { amountMinor: num(o.amountMinor), currency: currency(o.currency) }; }
function activity(v: unknown, publicId?: string): Activity {
  const o = obj(v), activityId = id(o.id);
  if (o.time !== undefined && (typeof o.time !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time))) return fail();
  return { id: activityId, name: str(o.name), description: str(o.description), ...(o.time !== undefined && { time: str(o.time) }), ...(o.cost !== undefined && { cost: cost(o.cost) }), images: list(o.images, (value) => {
    const image = obj(value), imageId = str(image.id), url = str(image.url);
    const expected = publicId ? `/api/itineraries/public/${publicId}/activities/${activityId}/images/${imageId}` : `/api/activities/${activityId}/images/${imageId}`;
    if (!/^[0-9a-f-]{36}\.(jpg|png)$/.test(imageId) || url !== expected) return fail();
    return { id: imageId, url };
  }) };
}
export function parseItinerary(v: unknown, ownerId: string): Itinerary {
  const o = obj(v); if (id(o.ownerId) !== ownerId) return fail();
  return parseBody(o);
}
function parseBody(o: Record<string, unknown>, publicId?: string): Itinerary {
  if (!["private", "public"].includes(String(o.visibility))) return fail();
  const result: Itinerary = { id: id(o.id), ownerId: id(o.ownerId), title: str(o.title), countryCodes: list(o.countryCodes, (v) => /^[A-Z]{2}$/.test(str(v)) ? str(v) : fail()), startDate: date(o.startDate), visibility: o.visibility as Itinerary["visibility"], revision: num(o.revision), createdAt: stamp(o.createdAt), updatedAt: stamp(o.updatedAt), budgetSummary: parseSummary(o.budgetSummary), days: list(o.days, (value) => {
    const d = obj(value), dayId = id(d.id);
    return { id: dayId, dayNumber: num(d.dayNumber), date: date(d.date), cityId: str(d.cityId), cityName: str(d.cityName), notes: str(d.notes), activities: list(d.activities, (v) => activity(v, publicId)), budgets: list(d.budgets, (value) => { const b = obj(value); if (!CATEGORIES.some((c) => c === b.category)) return fail(); return { ...cost(b), id: id(b.id), category: b.category as Category }; }), transportCosts: list(d.transportCosts, (value) => { const t = obj(value); if (id(t.dayId) !== dayId) return fail(); return { ...cost(t), id: id(t.id), dayId, fromCityId: str(t.fromCityId), toCityId: str(t.toCityId), mode: str(t.mode) }; }) };
  }), cityGroups: list(o.cityGroups, (value) => { const g = obj(value); return { cityId: str(g.cityId), cityName: str(g.cityName), firstDayNumber: num(g.firstDayNumber), dayCount: num(g.dayCount), startDate: date(g.startDate), endDate: date(g.endDate), activityTotals: totals(g.activityTotals), budgetTotals: totals(g.budgetTotals) }; }) };
  if (result.days.length > 60 || new Set(result.days.map((d) => d.id)).size !== result.days.length) return fail();
  if (o.clonedFrom !== undefined) { const a = obj(o.clonedFrom); result.clonedFrom = { itineraryId: id(a.itineraryId), authorId: id(a.authorId), authorName: str(a.authorName) }; }
  return result;
}
export function parsePublicItinerary(v: unknown): PublicItinerary {
  const o = obj(v), itineraryId = id(o.id), author = obj(o.author);
  if (o.visibility !== "public" || id(author.id) !== id(o.ownerId)) return fail();
  const body = parseBody(o, itineraryId);
  const projected = { ...body, visibility: "public" as const, author: { id: id(author.id), name: str(author.name) } };
  // The public DTO exposes only the declared author identity, never account/profile fields.
  const { ownerId: _ownerId, ...publicView } = projected;
  void _ownerId;
  return publicView;
}
export function parsePublicPage(v: unknown): PageResult<PublicItinerary> {
  const o = obj(v), m = obj(o.meta), meta = { page: num(m.page), limit: num(m.limit), total: num(m.total), totalPages: num(m.totalPages) }, data = list(o.data, parsePublicItinerary);
  if (meta.page < 1 || meta.limit !== 10 || meta.totalPages !== Math.ceil(meta.total / 10) || data.length > 10 || data.length > meta.total) return fail();
  return { data, meta };
}
export function parseItineraryPage(v: unknown, ownerId: string): PageResult<Itinerary> {
  const o = obj(v), m = obj(o.meta), meta = { page: num(m.page), limit: num(m.limit), total: num(m.total), totalPages: num(m.totalPages) }, data = list(o.data, (v) => parseItinerary(v, ownerId));
  if (meta.page < 1 || meta.limit !== 10 || meta.totalPages !== Math.ceil(meta.total / 10) || data.length > 10 || data.length > meta.total) return fail();
  return { data, meta };
}
export function reordered(dayIds: string[], selected: string, step: -1 | 1): string[] {
  const from = dayIds.indexOf(selected), to = from + step;
  if (from < 0 || to < 0 || to >= dayIds.length || new Set(dayIds).size !== dayIds.length) throw new Error("Reload the current day order before reordering.");
  const next = [...dayIds]; [next[from], next[to]] = [next[to], next[from]]; return next;
}
export function summaryMatches(summary: Summary, itinerary: Itinerary): boolean {
  const canonicalTotals = (value: Totals) => Object.entries(value).sort(([a], [b]) => a.localeCompare(b));
  const canonicalBucket = (value: Bucket) => [canonicalTotals(value.totalByCurrency), SUMMARY_CATEGORIES.map((key) => canonicalTotals(value.byCategory[key]))];
  const canonicalSummary = (value: NativeSummary) => [canonicalBucket(value), value.byDay.map((d) => [d.dayId, d.dayNumber, d.date, canonicalBucket(d)])];
  if (JSON.stringify(canonicalSummary(summary)) !== JSON.stringify(canonicalSummary(itinerary.budgetSummary))) return false;
  return !summary.converted || JSON.stringify(summary.converted.byDay.map((d) => [d.dayId, d.dayNumber, d.date])) === JSON.stringify(summary.byDay.map((d) => [d.dayId, d.dayNumber, d.date]));
}
