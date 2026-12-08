import { calendarDate, isId } from "./contracts";
export function publicPath(id: string): string { if (!isId(id)) throw new Error("Invalid itinerary ID."); return `/itineraries/${id.toLowerCase()}`; }
export function whole(value: string, label: string, min = 0, max = Number.MAX_SAFE_INTEGER): number {
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) < min || Number(value) > max) throw new Error(`${label} must be a whole number between ${min} and ${max}.`);
  return Number(value);
}
export function publicSearchQuery(fields: Record<string, string>, page = 1): string {
  whole(String(page), "Page", 1, Math.floor(Number.MAX_SAFE_INTEGER / 10));
  for (const key of Object.keys(fields)) if (!["search", "countryCode", "cityId", "minDays", "maxDays"].includes(key)) throw new Error("Unsupported public filter.");
  if (fields.countryCode && !/^[A-Z]{2}$/.test(fields.countryCode)) throw new Error("Select an official country.");
  if (fields.cityId && !/^[a-z][a-z0-9_-]{0,99}$/.test(fields.cityId)) throw new Error("Select an official city.");
  const min = fields.minDays ? whole(fields.minDays, "Minimum days", 0, 60) : 0, max = fields.maxDays ? whole(fields.maxDays, "Maximum days", 0, 60) : 60;
  if (min > max) throw new Error("Minimum days cannot exceed maximum days.");
  const query = new URLSearchParams({ page: String(page) });
  for (const [key, value] of Object.entries(fields)) if (value.trim()) query.set(key, value.trim());
  return `/itineraries/public/search?${query}`;
}
export function optionalDate(value: string, label: string): string | undefined { if (!value) return; if (!calendarDate(value)) throw new Error(`${label} must be a real YYYY-MM-DD date.`); return value; }
