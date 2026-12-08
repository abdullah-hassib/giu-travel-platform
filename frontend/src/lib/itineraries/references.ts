import { api } from "../api/client";
export interface Reference { id: string; name: string; countryCode?: string; cityId?: string }
export type ReferenceKind = "countries" | "cities" | "attractions" | "airports";
export async function references(kind: ReferenceKind, filters: { countryCode?: string; cityId?: string } = {}, signal?: AbortSignal): Promise<Reference[]> {
  const result = new Map<string, Reference>();
  for (let page = 1; page <= 100; page++) {
    const query = new URLSearchParams({ page: String(page), ...filters });
    const response = await api.request<unknown>(`/${kind}?${query}`, { access: "public", signal });
    if (!response || typeof response !== "object" || !("data" in response) || !Array.isArray(response.data) || !("meta" in response) || !response.meta || typeof response.meta !== "object") throw new Error("Official reference data could not be read.");
    const m = response.meta as Record<string, unknown>;
    if (m.page !== page || m.limit !== 10 || typeof m.totalPages !== "number" || !Number.isSafeInteger(m.totalPages) || m.totalPages < 0 || m.totalPages > 100 || response.data.length > 10) throw new Error("Official reference pagination is unsupported.");
    for (const value of response.data) {
      if (!value || typeof value !== "object") throw new Error("Official reference data is unsupported.");
      const v = value as Record<string, unknown>, key = kind === "countries" ? v.code : kind === "cities" ? v.city_id : kind === "airports" ? v.iata_code : v.attraction_id;
      if (typeof key !== "string" || typeof v.name !== "string" || (kind === "countries" ? !/^[A-Z]{2}$/.test(key) : kind === "airports" ? !/^[A-Z]{3}$/.test(key) : !/^[a-z][a-z0-9_-]{0,99}$/.test(key))) throw new Error("Official reference identifiers are unsupported.");
      if ((kind === "cities" && (typeof v.country_code !== "string" || (filters.countryCode && v.country_code !== filters.countryCode))) || (kind === "attractions" && (typeof v.city_id !== "string" || (filters.cityId && v.city_id !== filters.cityId)))) throw new Error("Official reference locations did not match the selected filter.");
      result.set(key, { id: key, name: kind === "airports" ? `${v.name} (${key})` : v.name, ...(kind === "cities" && { countryCode: String(v.country_code) }), ...(kind === "attractions" && { cityId: String(v.city_id) }) });
    }
    if (page >= m.totalPages) return [...result.values()];
  }
  throw new Error("The official reference list is too large to load safely.");
}
