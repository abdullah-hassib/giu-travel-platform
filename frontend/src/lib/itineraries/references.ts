import { allReferences, referenceId } from "../reference/api";
export interface Reference { id: string; name: string; countryCode?: string; cityId?: string; timeZone?: string }
export type ReferenceKind = "countries" | "cities" | "attractions" | "airports";
export async function references(kind: ReferenceKind, filters: { countryCode?: string; cityId?: string } = {}, signal?: AbortSignal): Promise<Reference[]> {
  return (await allReferences(kind, filters, signal)).map(row => ({
    id: referenceId(kind, row),
    name: "iata_code" in row ? `${row.iata_code} · ${row.name} · ${row.city_id}, ${row.country_code} (${row.time_zone})` : row.name,
    ...("country_code" in row && { countryCode: row.country_code }),
    ...("city_id" in row && { cityId: row.city_id }),
    ...("time_zone" in row && { timeZone: row.time_zone }),
  }));
}
