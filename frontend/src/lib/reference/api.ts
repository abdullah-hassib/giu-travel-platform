import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import type { ReferenceKind, ReferenceFilters, ReferenceMap } from "./types";

const code2 = /^[A-Z]{2}$/;
const code3 = /^[A-Z]{3}$/;
const identifier = /^[a-z][a-z0-9_-]{0,99}$/;
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const unsupported = () => new Error("Official reference data could not be read. Please retry.");

function field(row: Record<string, unknown>, key: string, pattern?: RegExp): string {
  const value = row[key];
  if (typeof value !== "string" || !value.trim() || (pattern && !pattern.test(value))) throw unsupported();
  return value;
}

export function parseReference<K extends ReferenceKind>(kind: K, value: unknown): ReferenceMap[K] {
  if (!record(value)) throw unsupported();
  const name = () => field(value, "name");
  const city = () => field(value, "city_id", identifier);
  const country = () => field(value, "country_code", code2);
  let row: ReferenceMap[ReferenceKind];
  switch (kind) {
    case "countries": row = { code: field(value, "code", code2), name: name(), currency: field(value, "currency", code3) }; break;
    case "cities": row = { city_id: city(), name: name(), country_code: country() }; break;
    case "airports": {
      const zone = field(value, "time_zone");
      try { new Intl.DateTimeFormat("en", { timeZone: zone }); } catch { throw unsupported(); }
      row = { iata_code: field(value, "iata_code", code3), name: name(), city_id: city(), country_code: country(), time_zone: zone }; break;
    }
    case "attractions": row = { attraction_id: field(value, "attraction_id", identifier), name: name(), city_id: city() }; break;
    case "currencies": row = { code: field(value, "code", code3) }; break;
    default: throw unsupported();
  }
  return row as ReferenceMap[K];
}

export function referenceId(kind: ReferenceKind, row: ReferenceMap[ReferenceKind]): string {
  switch (kind) {
    case "countries": case "currencies": return (row as ReferenceMap["countries"]).code;
    case "cities": return (row as ReferenceMap["cities"]).city_id;
    case "airports": return (row as ReferenceMap["airports"]).iata_code;
    case "attractions": return (row as ReferenceMap["attractions"]).attraction_id;
  }
}

export function referenceQuery(kind: ReferenceKind, filters: ReferenceFilters = {}): string {
  const params = new URLSearchParams({ page: String(filters.page ?? 1) });
  if (filters.search?.trim()) params.set("search", filters.search.trim());
  if (filters.countryCode) {
    if (!["cities", "airports", "attractions"].includes(kind)) throw new Error("Country filtering is not supported for this list.");
    params.set("countryCode", filters.countryCode);
  }
  if (filters.cityId) {
    if (!["airports", "attractions"].includes(kind)) throw new Error("City filtering is not supported for this list.");
    params.set("cityId", filters.cityId);
  }
  return `/${kind}?${params}`;
}

export function parseReferencePage<K extends ReferenceKind>(kind: K, value: unknown, filters: ReferenceFilters = {}): PageResult<ReferenceMap[K]> {
  if (!record(value) || !Array.isArray(value.data) || !record(value.meta)) throw unsupported();
  const { page, limit, total, totalPages } = value.meta;
  if (page !== (filters.page ?? 1) || limit !== 10 || typeof total !== "number" || !Number.isSafeInteger(total) || total < 0 ||
      typeof totalPages !== "number" || totalPages !== Math.ceil(total / 10) || value.data.length > 10 ||
      value.data.length !== Math.max(0, Math.min(10, total - ((page as number) - 1) * 10))) throw unsupported();
  const data = value.data.map(row => parseReference(kind, row));
  for (const row of data) {
    if (filters.countryCode && "country_code" in row && row.country_code !== filters.countryCode) throw unsupported();
    if (filters.cityId && "city_id" in row && row.city_id !== filters.cityId) throw unsupported();
  }
  return { data, meta: { page: page as number, limit, total, totalPages } };
}

export async function listReferences<K extends ReferenceKind>(kind: K, filters: ReferenceFilters = {}, signal?: AbortSignal): Promise<PageResult<ReferenceMap[K]>> {
  return parseReferencePage(kind, await api.request<unknown>(referenceQuery(kind, filters), { access: "public", signal }), filters);
}

export async function getReference<K extends ReferenceKind>(kind: K, id: string, signal?: AbortSignal): Promise<ReferenceMap[K]> {
  const row = parseReference(kind, await api.request<unknown>(`/${kind}/${encodeURIComponent(id)}`, { access: "public", signal }));
  const expected = kind === "countries" || kind === "currencies" || kind === "airports" ? id.toUpperCase() : id.toLowerCase();
  if (referenceId(kind, row) !== expected) throw unsupported();
  return row;
}

/** The reviewed dataset is small. Fetch all authoritative ten-row pages once per form,
 * deduplicate by official ID, and bound unexpected pagination. No failed/stale cache. */
export async function allReferences<K extends ReferenceKind>(kind: K, filters: Omit<ReferenceFilters, "page"> = {}, signal?: AbortSignal): Promise<ReferenceMap[K][]> {
  const rows = new Map<string, ReferenceMap[K]>();
  for (let page = 1; page <= 100; page++) {
    const result = await listReferences(kind, { ...filters, page }, signal);
    if (result.meta.totalPages > 100) throw unsupported();
    for (const entry of result.data) rows.set(referenceId(kind, entry), entry);
    if (page >= result.meta.totalPages) {
      if (rows.size !== result.meta.total) throw unsupported();
      return [...rows.values()];
    }
  }
  throw unsupported();
}
