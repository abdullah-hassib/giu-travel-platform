import type { PageResult } from "../api/contracts";
import { calendarDate, isId } from "./contracts";
import { minorUnits } from "./money";
import { optionalDate, whole } from "./public-search";
export const CABINS = ["Economy", "Premium Economy", "Business", "First"] as const;
export interface HotelSelection { cityId: string; firstDayNumber: number; dayCount: number; checkIn: string; checkOut: string }
export interface HotelResult { id: string; name: string; cityId: string; countryCode: string; address: string; starRating: number; averageRating: number | null; ratingCount: number; freeRooms: number; pricePerNightMinor: number; currency: "USD" }
export interface Hotels extends PageResult<HotelResult> { selection: HotelSelection }
export interface FlightSelection { cityId: string; destinationAirportCodes: string[]; departureDate: string; returnDate: string | null }
export interface FlightResult { id: string; flightNumber: string; status: string; airline: { id: string; name: string; code: string }; departureAirport: { iata_code: string; name: string; time_zone: string }; arrivalAirport: { iata_code: string; name: string; time_zone: string }; departureLocalDateTime: string; arrivalLocalDateTime: string; durationMinutes: number; totalAmountMinor: number; currency: "USD"; cabins: { category: string; pricePerSeatMinor: number; totalAmountMinor: number; availableSeats: number; freeBags: number; maxWeightPerBag: number }[] }
export interface Flights { selection: FlightSelection; criteria: { departureAirportCode: string; arrivalAirportCodes: string[]; departureDate: string; returnDate: string | null; passengers: number; adults: number; children: number; infants: number; seatsRequired: number }; outbound: PageResult<FlightResult>; inbound: PageResult<FlightResult> | null }
export type SearchQuery = Record<string, string>;
const bad = (): never => { throw new Error("The service returned unsupported itinerary search results. Refresh before continuing."); };
const obj = (v: unknown): Record<string, unknown> => v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : bad();
const str = (v: unknown): string => typeof v === "string" ? v : bad();
const num = (v: unknown): number => typeof v === "number" && Number.isSafeInteger(v) && v >= 0 ? v : bad();
const finite = (v: unknown): number => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : bad();
const id = (v: unknown): string => typeof v === "string" && isId(v) ? v.toLowerCase() : bad();
const date = (v: unknown): string => typeof v === "string" && calendarDate(v) ? v : bad();
const airportCode = (v: unknown): string => typeof v === "string" && /^[A-Z]{3}$/.test(v) ? v : bad();
const array = <T>(v: unknown, parse: (v: unknown) => T): T[] => Array.isArray(v) ? v.map(parse) : bad();
function page<T>(v: unknown, parse: (v: unknown) => T): PageResult<T> {
  const o = obj(v), m = obj(o.meta), meta = { page: num(m.page), limit: num(m.limit), total: num(m.total), totalPages: num(m.totalPages) }, data = array(o.data, parse);
  if (meta.page < 1 || meta.limit !== 10 || meta.totalPages !== Math.ceil(meta.total / 10) || data.length > 10 || data.length > meta.total) return bad();
  return { data, meta };
}
export function parseHotels(v: unknown): Hotels {
  const o = obj(v), s = obj(o.selection);
  const selection = { cityId: str(s.cityId), firstDayNumber: num(s.firstDayNumber), dayCount: num(s.dayCount), checkIn: date(s.checkIn), checkOut: date(s.checkOut) };
  if (!selection.firstDayNumber || !selection.dayCount || selection.checkOut <= selection.checkIn) return bad();
  return { selection, ...page(o, (v) => { const h = obj(v); if (h.currency !== "USD" || h.cityId !== selection.cityId) return bad(); return { id: id(h.id), name: str(h.name), cityId: str(h.cityId), countryCode: str(h.countryCode), address: str(h.address), starRating: finite(h.starRating), averageRating: h.averageRating === null ? null : finite(h.averageRating), ratingCount: num(h.ratingCount), freeRooms: num(h.freeRooms), pricePerNightMinor: num(h.pricePerNightMinor), currency: "USD" as const }; }) };
}
function flight(v: unknown): FlightResult {
  const f = obj(v), a = obj(f.airline);
  const airport = (v: unknown) => { const a = obj(v); return { iata_code: airportCode(a.iata_code), name: str(a.name), time_zone: str(a.time_zone) }; };
  if (f.currency !== "USD" || !["Scheduled", "Cancelled", "Departed"].includes(String(f.status))) return bad();
  return { id: id(f.id), flightNumber: str(f.flightNumber), status: str(f.status), airline: { id: id(a.id), name: str(a.name), code: str(a.code) }, departureAirport: airport(f.departureAirport), arrivalAirport: airport(f.arrivalAirport), departureLocalDateTime: str(f.departureLocalDateTime), arrivalLocalDateTime: str(f.arrivalLocalDateTime), durationMinutes: finite(f.durationMinutes), totalAmountMinor: num(f.totalAmountMinor), currency: "USD", cabins: array(f.cabins, (v) => { const c = obj(v); if (!CABINS.some((known) => known === c.category)) return bad(); return { category: str(c.category), pricePerSeatMinor: num(c.pricePerSeatMinor), totalAmountMinor: num(c.totalAmountMinor), availableSeats: num(c.availableSeats), freeBags: num(c.freeBags), maxWeightPerBag: finite(c.maxWeightPerBag) }; }) };
}
export function parseFlights(v: unknown): Flights {
  const o = obj(v), s = obj(o.selection), c = obj(o.criteria);
  const selection = { cityId: str(s.cityId), destinationAirportCodes: array(s.destinationAirportCodes, airportCode), departureDate: date(s.departureDate), returnDate: s.returnDate === null ? null : date(s.returnDate) };
  const criteria = { departureAirportCode: airportCode(c.departureAirportCode), arrivalAirportCodes: array(c.arrivalAirportCodes, airportCode), departureDate: date(c.departureDate), returnDate: c.returnDate === null ? null : date(c.returnDate), passengers: num(c.passengers), adults: num(c.adults), children: num(c.children), infants: num(c.infants), seatsRequired: num(c.seatsRequired) };
  if (criteria.departureDate !== selection.departureDate || criteria.returnDate !== selection.returnDate || criteria.arrivalAirportCodes.some((code) => !selection.destinationAirportCodes.includes(code)) || !criteria.passengers || !criteria.adults) return bad();
  const outbound = page(o.outbound, flight), inbound = o.inbound === null ? null : page(o.inbound, flight);
  if (!!inbound !== !!selection.returnDate || outbound.data.some((f) => f.departureAirport.iata_code !== criteria.departureAirportCode || !criteria.arrivalAirportCodes.includes(f.arrivalAirport.iata_code)) || inbound?.data.some((f) => f.arrivalAirport.iata_code !== criteria.departureAirportCode || !criteria.arrivalAirportCodes.includes(f.departureAirport.iata_code))) return bad();
  return { selection, criteria, outbound, inbound };
}
function prices(data: FormData): SearchQuery {
  const result: SearchQuery = {};
  for (const key of ["minPrice", "maxPrice"]) { const value = String(data.get(key) ?? ""); if (value) result[`${key}Minor`] = String(minorUnits(value, "USD", ["USD"])); }
  if (result.minPriceMinor && result.maxPriceMinor && Number(result.minPriceMinor) > Number(result.maxPriceMinor)) throw new Error("Minimum price cannot exceed maximum price.");
  return result;
}
export function hotelQuery(data: FormData, dayIds: string[]): SearchQuery {
  const dayId = String(data.get("dayId")); if (!dayIds.includes(dayId)) throw new Error("Select a current itinerary city group.");
  const q = { dayId, guests: String(whole(String(data.get("guests")), "Guests", 1, 100)), rooms: String(whole(String(data.get("rooms")), "Rooms", 1, 20)), page: "1", ...prices(data) };
  const rating = String(data.get("minRating") ?? ""); if (rating && (!Number.isFinite(Number(rating)) || Number(rating) < 1 || Number(rating) > 5)) throw new Error("Minimum rating must be between 1 and 5.");
  const sortBy = String(data.get("sortBy") ?? "price"), order = String(data.get("order") ?? "asc");
  if (!["price", "rating"].includes(sortBy) || !["asc", "desc"].includes(order)) throw new Error("Select supported hotel sorting.");
  return { ...q, ...(rating && { minRating: rating }), sortBy, order };
}
export function flightQuery(data: FormData, airports: string[]): SearchQuery {
  const originAirportCode = String(data.get("originAirportCode")); if (!airports.includes(originAirportCode)) throw new Error("Choose an official origin airport.");
  const passengers = whole(String(data.get("passengers")), "Passengers", 1), children = whole(String(data.get("children")), "Children"), infants = whole(String(data.get("infants")), "Infants"), adults = passengers - children - infants;
  if (!Number.isSafeInteger(adults) || adults < 1 || infants > adults) throw new Error("Include at least one adult; infants cannot outnumber adults.");
  const departureDate = optionalDate(String(data.get("departureDate") ?? ""), "Departure"), returnDate = optionalDate(String(data.get("returnDate") ?? ""), "Return");
  if (departureDate && returnDate && returnDate < departureDate) throw new Error("Return date cannot precede departure date.");
  const cabinCategory = String(data.get("cabinCategory") ?? ""), sortBy = String(data.get("sortBy") ?? "price"), order = String(data.get("order") ?? "asc");
  if ((cabinCategory && !CABINS.some((c) => c === cabinCategory)) || !["price", "duration", "departureTime"].includes(sortBy) || !["asc", "desc"].includes(order)) throw new Error("Select supported flight filters.");
  return { originAirportCode, passengers: String(passengers), children: String(children), infants: String(infants), roundTrip: data.get("roundTrip") === "on" ? "true" : "false", page: "1", returnPage: "1", ...prices(data), ...(departureDate && { departureDate }), ...(returnDate && { returnDate }), ...(cabinCategory && { cabinCategory }), sortBy, order };
}
export function searchPath(id: string, kind: "hotels" | "flights", query: SearchQuery): string { if (!isId(id)) throw new Error("Invalid itinerary ID."); return `/itineraries/${id}/${kind}?${new URLSearchParams(query)}`; }
export function matchHotelRequest(value: Hotels, query: SearchQuery): Hotels {
  if (value.meta.page !== Number(query.page)) return bad();
  return value;
}
export function matchFlightRequest(value: Flights, query: SearchQuery): Flights {
  const c = value.criteria;
  if (c.departureAirportCode !== query.originAirportCode || c.passengers !== Number(query.passengers) || c.children !== Number(query.children) || c.infants !== Number(query.infants) || c.adults !== c.passengers - c.children - c.infants || c.seatsRequired !== c.passengers - c.infants || value.outbound.meta.page !== Number(query.page) || (value.inbound && value.inbound.meta.page !== Number(query.returnPage)) || (query.departureDate && c.departureDate !== query.departureDate) || (query.returnDate && c.returnDate !== query.returnDate) || !!c.returnDate !== (query.roundTrip === "true" || !!query.returnDate)) return bad();
  return value;
}
// Teammates can consume these validated contexts once their actual route/component is reviewed.
export interface HotelHandoff { itineraryId: string; request: SearchQuery; selection: HotelSelection; hotel: HotelResult }
export interface FlightHandoff { itineraryId: string; request: SearchQuery; selection: FlightSelection; criteria: Flights["criteria"]; leg: "outbound" | "inbound"; flight: FlightResult }
