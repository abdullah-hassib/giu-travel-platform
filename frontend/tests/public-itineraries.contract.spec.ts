import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { parseItinerary, parsePublicItinerary, parsePublicPage } from "../src/lib/itineraries/contracts";
import { flightQuery, hotelQuery, matchFlightRequest, parseFlights, parseHotels, searchPath, CABINS } from "../src/lib/itineraries/search-contracts";
import { publicPath, publicSearchQuery } from "../src/lib/itineraries/public-search";
import { loginUrl } from "../src/lib/auth/routes";
const id = "507f1f77bcf86cd799439011", other = "507f1f77bcf86cd799439012";
const categories = Object.fromEntries(["food", "accommodation", "in_city_transport", "activities", "intercity_transport"].map((c) => [c, {}]));
const trip = { id, ownerId: id, title: "Public journey", countryCodes: ["EG"], startDate: "2027-06-01", visibility: "public", revision: 1, createdAt: "2026-12-08T00:00:00Z", updatedAt: "2026-12-08T00:00:00Z", days: [], cityGroups: [], budgetSummary: { totalByCurrency: {}, byCategory: categories, byDay: [] }, author: { id, name: "Public Author", email: "not-public@example.test" }, email: "must-not-project" };
const form = (data: Record<string, string>) => { const body = new FormData(); for (const [k, v] of Object.entries(data)) body.set(k, v); return body; };
test("public DTO projection does not weaken private ownership or expose account extras", () => {
  const value = parsePublicItinerary(trip); expect(value.author).toEqual({ id, name: "Public Author" }); expect(value).not.toHaveProperty("ownerId"); expect(value).not.toHaveProperty("email");
  expect(() => parseItinerary(trip, other)).toThrow(); expect(() => parsePublicItinerary({ ...trip, visibility: "private" })).toThrow(); expect(() => parsePublicItinerary({ ...trip, author: { id: other, name: "Wrong author" } })).toThrow();
  expect(() => parsePublicPage({ data: [trip], meta: { page: 1, limit: 20, total: 1, totalPages: 1 } })).toThrow();
});
test("owner/public media namespaces cannot be substituted and attribution is preserved", () => {
  const imageId = "12345678-1234-1234-1234-123456789abc.png";
  const day = { id: other, dayNumber: 1, date: "2027-06-01", cityId: "cairo", cityName: "Cairo", notes: "", activities: [{ id: other, name: "Museum", description: "", images: [{ id: imageId, url: `/api/itineraries/public/${id}/activities/${other}/images/${imageId}` }] }], budgets: [], transportCosts: [] };
  expect(parsePublicItinerary({ ...trip, days: [day] }).days[0].activities[0].images).toHaveLength(1);
  expect(() => parseItinerary({ ...trip, days: [day] }, id)).toThrow();
  expect(() => parsePublicItinerary({ ...trip, days: [{ ...day, activities: [{ ...day.activities[0], images: [{ id: imageId, url: `/api/activities/${other}/images/${imageId}` }] }] }] })).toThrow();
  const clonedFrom = { itineraryId: other, authorId: other, authorName: "Original Author" }; expect(parseItinerary({ ...trip, visibility: "private", clonedFrom }, id).clonedFrom).toEqual(clonedFrom);
});
test("public filters validate duration/IDs, encode literal text and preserve safe login returns", () => {
  const path = publicSearchQuery({ search: "Cairo & coast", countryCode: "EG", cityId: "cairo", minDays: "0", maxDays: "60" }, 2);
  expect(Object.fromEntries(new URL(path, "https://controlled.invalid").searchParams)).toEqual({ page: "2", search: "Cairo & coast", countryCode: "EG", cityId: "cairo", minDays: "0", maxDays: "60" });
  expect(() => publicSearchQuery({ minDays: "4", maxDays: "2" })).toThrow(); expect(() => publicSearchQuery({ maxDays: "61" })).toThrow(); expect(() => publicSearchQuery({ visibility: "private" })).toThrow(); expect(() => publicPath("../private")).toThrow();
  expect(new URL(loginUrl(publicPath(id)), "https://controlled.invalid").searchParams.get("returnTo")).toBe(`/itineraries/${id}`);
});
test("hotel request derives no city/date fields and uses real occupancy/price filters", () => {
  const q = hotelQuery(form({ dayId: id, guests: "2", rooms: "1", minPrice: "0.29", maxPrice: "123.45", minRating: "4.5", sortBy: "rating", order: "desc" }), [id]);
  expect(q).toEqual({ dayId: id, guests: "2", rooms: "1", page: "1", minPriceMinor: "29", maxPriceMinor: "12345", minRating: "4.5", sortBy: "rating", order: "desc" });
  expect(searchPath(id, "hotels", q)).not.toContain("checkIn"); expect(() => hotelQuery(form({ dayId: id, guests: "101", rooms: "1" }), [id])).toThrow(); expect(() => hotelQuery(form({ dayId: other, guests: "1", rooms: "1" }), [id])).toThrow();
});
test("flight requests validate actual passenger/cabin/date rules without inventing destination/default dates", () => {
  const q = flightQuery(form({ originAirportCode: "JFK", passengers: "3", children: "1", infants: "1", cabinCategory: "Business", roundTrip: "on", sortBy: "duration", order: "asc" }), ["JFK"]);
  expect(q).toMatchObject({ originAirportCode: "JFK", passengers: "3", children: "1", infants: "1", cabinCategory: "Business", roundTrip: "true", page: "1", returnPage: "1" }); expect(q).not.toHaveProperty("departureDate"); expect(q).not.toHaveProperty("arrivalAirportCode");
  expect(() => flightQuery(form({ originAirportCode: "XXX", passengers: "1", children: "0", infants: "0" }), ["JFK"])).toThrow(); expect(() => flightQuery(form({ originAirportCode: "JFK", passengers: "2", children: "0", infants: "2" }), ["JFK"])).toThrow();
});
test("search response parsers require authoritative selections, ten-row metadata and USD", () => {
  const selection = { cityId: "cairo", firstDayNumber: 1, dayCount: 2, checkIn: "2027-06-01", checkOut: "2027-06-03" }, meta = { page: 1, limit: 10, total: 0, totalPages: 0 };
  expect(parseHotels({ selection, data: [], meta }).selection).toEqual(selection); expect(() => parseHotels({ selection: { ...selection, checkOut: "2027-05-01" }, data: [], meta })).toThrow();
  const response = { selection: { cityId: "cairo", destinationAirportCodes: ["CAI"], departureDate: "2027-06-01", returnDate: null }, criteria: { departureAirportCode: "JFK", arrivalAirportCodes: ["CAI"], departureDate: "2027-06-01", returnDate: null, passengers: 1, adults: 1, children: 0, infants: 0, seatsRequired: 1 }, outbound: { data: [], meta }, inbound: null };
  expect(parseFlights(response).selection.destinationAirportCodes).toEqual(["CAI"]); expect(() => parseFlights({ ...response, criteria: { ...response.criteria, arrivalAirportCodes: ["CDG"] } })).toThrow();
  const query = { originAirportCode: "JFK", passengers: "1", children: "0", infants: "0", page: "1", returnPage: "1", roundTrip: "false" };
  expect(matchFlightRequest(parseFlights(response), query).criteria.departureAirportCode).toBe("JFK"); expect(() => matchFlightRequest(parseFlights(response), { ...query, originAirportCode: "DXB" })).toThrow();
  const flight = { id, flightNumber: "SYN1", status: "Scheduled", airline: { id, name: "Synthetic", code: "SYN" }, departureAirport: { iata_code: "JFK", name: "Origin", time_zone: "America/New_York" }, arrivalAirport: { iata_code: "CAI", name: "Destination", time_zone: "Africa/Cairo" }, departureLocalDateTime: "2027-06-01T09:00:00-04:00", arrivalLocalDateTime: "2027-06-01T18:00:30+02:00", durationMinutes: 180.5, totalAmountMinor: 10000, currency: "USD", cabins: [] };
  expect(parseFlights({ ...response, outbound: { data: [flight], meta: { ...meta, total: 1, totalPages: 1 } } }).outbound.data[0].durationMinutes).toBe(180.5);
});
test("source contracts anchor cabin values, public privacy, cloning and itinerary-derived searches", () => {
  const cabin = readFileSync("../backend/src/modules/flights/schemas/flight-cabin.schema.ts", "utf8"), hotels = readFileSync("../backend/src/modules/itineraries/itinerary-hotels.controller.ts", "utf8"), flights = readFileSync("../backend/src/modules/itineraries/itinerary-flights.controller.ts", "utf8"), source = readFileSync("../backend/src/modules/itineraries/itineraries.service.ts", "utf8");
  for (const code of CABINS) expect(cabin).toContain(`'${code}'`); for (const field of ["dayId", "selection", "checkOut", "cityId"]) expect(hotels).toContain(field); for (const field of ["originAirportCode", "destinationAirportCodes", "roundTrip", "returnDate"]) expect(flights).toContain(field);
  expect(source).toContain("moderationHidden: { $ne: true }"); expect(source).toContain("clonedFrom"); expect(source).toContain("visibility: 'private'");
});
