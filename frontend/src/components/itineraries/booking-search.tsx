"use client";
import { useCallback, useState, type FormEvent } from "react";
import type { Itinerary } from "@/lib/itineraries/contracts";
import { CABINS, flightQuery, hotelQuery, matchHotelRequest, matchFlightRequest, parseFlights, parseHotels, searchPath, type FlightHandoff, type HotelHandoff, type SearchQuery } from "@/lib/itineraries/search-contracts";
import { itineraryFlightPath } from "@/lib/itineraries/flight-handoff";
import type { Reference } from "@/lib/itineraries/references";
import { useResource } from "@/lib/itineraries/use-resource";
import { money } from "@/lib/itineraries/money";
import { errorMessage } from "@/lib/api/errors";
import { LinkButton, Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Pagination } from "../ui/pagination";
import { Alert, PageState } from "../ui/status";
import { AirportReferenceSelect } from "@/components/reference/reference-select";

function PriceFields() { return <><FormField label="Minimum price (USD)" name="minPrice" inputMode="decimal" /><FormField label="Maximum price (USD)" name="maxPrice" inputMode="decimal" /></>; }
export function ItineraryBookingSearch({ itinerary, onHotelSelect, onFlightSelect }: { itinerary: Itinerary; onHotelSelect?: (c: HotelHandoff) => void; onFlightSelect?: (c: FlightHandoff) => void }) {
  return <section className="itinerary-panel"><h2>Find stays and flights</h2><p className="muted">Search current availability for your plan. Results do not reserve rooms or seats.</p><details><summary>Hotels for a city group</summary><HotelSearch itinerary={itinerary} onSelect={onHotelSelect} /></details><details><summary>Flights to the first city</summary><FlightSearch itinerary={itinerary} onSelect={onFlightSelect} /></details></section>;
}
function HotelSearch({ itinerary, onSelect }: { itinerary: Itinerary; onSelect?: (c: HotelHandoff) => void }) {
  const [query, setQuery] = useState<SearchQuery | null>(null), [error, setError] = useState("");
  const parse = useCallback((v: unknown) => matchHotelRequest(parseHotels(v), query!), [query]);
  const resource = useResource(query ? searchPath(itinerary.id, "hotels", query) : null, parse);
  const groups = itinerary.cityGroups.map((g) => ({ group: g, day: itinerary.days.find((d) => d.dayNumber === g.firstDayNumber) })).filter((g) => !!g.day);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { setQuery(hotelQuery(new FormData(event.currentTarget), itinerary.days.map((d) => d.id))); setError(""); resource.refresh(); } catch (failure) { setError(errorMessage(failure)); } }
  return <section className="itinerary-search"><form className="admin-filters" aria-label="Itinerary hotel search" onSubmit={submit} noValidate>
    <div className="field"><label htmlFor="hotel-group">City group</label><select id="hotel-group" name="dayId" disabled={!groups.length}>{groups.map(({ group, day }) => <option key={day!.id} value={day!.id}>{group.cityName} · {group.startDate} to {group.endDate}</option>)}</select></div>
    <FormField label="Guests" name="guests" inputMode="numeric" defaultValue="1" /><FormField label="Rooms" name="rooms" inputMode="numeric" defaultValue="1" /><PriceFields /><FormField label="Minimum hotel rating" name="minRating" inputMode="decimal" />
    <div className="field"><label htmlFor="hotel-sort">Hotel sort</label><select id="hotel-sort" name="sortBy"><option value="price">Price</option><option value="rating">Rating</option></select></div><div className="field"><label htmlFor="hotel-order">Hotel order</label><select id="hotel-order" name="order"><option value="asc">Ascending</option><option value="desc">Descending</option></select></div><Button type="submit" pending={resource.loading}>Search hotels</Button>
  </form>{!groups.length && <p>Add an itinerary day before selecting a hotel city group.</p>}{error && <Alert tone="error">{error}</Alert>}
    {query && (resource.loading || resource.error) && <PageState loading={resource.loading} title={resource.loading ? "Searching hotels…" : "Hotel search unavailable"} description={resource.error || undefined} action={resource.error ? <Button onClick={resource.refresh}>Retry hotel search</Button> : undefined} />}
    {resource.value && <section aria-label="Itinerary hotel results"><h3>Hotel search selection</h3><p>City: {resource.value.selection.cityId} · Check-in: {resource.value.selection.checkIn} · Check-out (exclusive): {resource.value.selection.checkOut}</p>{!resource.value.data.length && <p>No available hotels match this search.</p>}
      {resource.value.data.map((h) => <article className="itinerary-entry" key={h.id}><h4>{h.name}</h4><p>{h.address} · {h.cityId}, {h.countryCode}</p><p>{h.starRating} stars · {h.averageRating === null ? "Not yet rated" : `Rating ${h.averageRating}/5 (${h.ratingCount})`}</p><p>{money(h.pricePerNightMinor, "USD")} per night (cheapest qualifying room) · {h.freeRooms} free rooms</p>{onSelect ? <Button onClick={() => onSelect({ itineraryId: itinerary.id, request: query!, selection: resource.value!.selection, hotel: h })}>Continue with this hotel</Button> : <LinkButton href={`/hotels/${h.id}?${new URLSearchParams({ checkIn: resource.value!.selection.checkIn, checkOut: resource.value!.selection.checkOut, guests: query!.guests ?? "1" })}`}>Continue with this hotel</LinkButton>}</article>)}
      <Pagination meta={resource.value.meta} onPageChange={(page) => setQuery((q) => ({ ...q!, page: String(page) }))} /><p className="muted">Availability may change. Continue to select rooms and verify current availability.</p>
    </section>}
  </section>;
}
function FlightSearch({ itinerary, onSelect }: { itinerary: Itinerary; onSelect?: (c: FlightHandoff) => void }) {
  const [query, setQuery] = useState<SearchQuery | null>(null), [error, setError] = useState(""), [origin, setOrigin] = useState(""), [airports, setAirports] = useState<Reference[]>([]);
  const parse = useCallback((v: unknown) => matchFlightRequest(parseFlights(v), query!), [query]);
  const resource = useResource(query ? searchPath(itinerary.id, "flights", query) : null, parse);
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); try { const data = new FormData(event.currentTarget); data.set("originAirportCode", origin); setQuery(flightQuery(data, airports.map((a) => a.id))); setError(""); resource.refresh(); } catch (failure) { setError(errorMessage(failure)); } }
  return <section className="itinerary-search"><form className="admin-filters" aria-label="Itinerary flight search" onSubmit={submit} noValidate>
    <AirportReferenceSelect label="Origin airport" value={origin} onOptions={setAirports} onChange={setOrigin} />
    <FormField label="Total passengers (including infants)" name="passengers" inputMode="numeric" defaultValue="1" /><FormField label="Children" name="children" inputMode="numeric" defaultValue="0" /><FormField label="Infants" name="infants" inputMode="numeric" defaultValue="0" />
    <div className="field"><label htmlFor="flight-cabin">Cabin</label><select id="flight-cabin" name="cabinCategory"><option value="">Any available cabin</option>{CABINS.map((c) => <option key={c}>{c}</option>)}</select></div>
    <label className="itinerary-check"><input type="checkbox" name="roundTrip" />Round trip</label><FormField label="Departure date override (optional)" name="departureDate" type="date" /><FormField label="Return date override (optional)" name="returnDate" type="date" /><PriceFields />
    <div className="field"><label htmlFor="flight-sort">Flight sort</label><select id="flight-sort" name="sortBy"><option value="price">Price</option><option value="duration">Duration</option><option value="departureTime">Departure time</option></select></div><div className="field"><label htmlFor="flight-order">Flight order</label><select id="flight-order" name="order"><option value="asc">Ascending</option><option value="desc">Descending</option></select></div><Button type="submit" pending={resource.loading}>Search flights</Button>
  </form><p className="muted">Leave dates blank to use the itinerary dates selected by the service. An explicit return date also enables return search.</p>{error && <Alert tone="error">{error}</Alert>}
    {query && (resource.loading || resource.error) && <PageState loading={resource.loading} title={resource.loading ? "Searching flights…" : "Flight search unavailable"} description={resource.error || undefined} action={resource.error ? <Button onClick={resource.refresh}>Retry flight search</Button> : undefined} />}
    {resource.value && <section aria-label="Itinerary flight results"><h3>Flight search selection</h3><p>Origin: {resource.value.criteria.departureAirportCode} · Destination city: {resource.value.selection.cityId} · Airports: {resource.value.selection.destinationAirportCodes.join(", ") || "None"}</p><p>Departure: {resource.value.selection.departureDate} · Return: {resource.value.selection.returnDate ?? "One way"}</p><p>{resource.value.criteria.adults} adults, {resource.value.criteria.children} children, {resource.value.criteria.infants} infants · {resource.value.criteria.seatsRequired} seats required</p>
      {(["outbound", "inbound"] as const).map((leg) => { const results = resource.value![leg]; return results && <section key={leg} aria-label={`${leg} flights`}><h4>{leg === "outbound" ? "Outbound" : "Return"} flights</h4>{!results.data.length && <p>No available flights match this leg.</p>}{results.data.map((f) => <article className="itinerary-entry" key={f.id}><h4>{f.airline.name} · {f.flightNumber}</h4><p>{f.departureAirport.iata_code} → {f.arrivalAirport.iata_code} · {f.status}</p><p>{f.departureLocalDateTime} ({f.departureAirport.time_zone}) → {f.arrivalLocalDateTime} ({f.arrivalAirport.time_zone})</p><p>{f.durationMinutes} minutes · lowest eligible party fare {money(f.totalAmountMinor, "USD")}</p>{f.cabins.map((c) => <p key={c.category}>{c.category}: {money(c.pricePerSeatMinor, "USD")} per seat · party fare {money(c.totalAmountMinor, "USD")} · {c.availableSeats} seats available · {c.freeBags} free bags, {c.maxWeightPerBag} kg each</p>)}{onSelect ? <Button onClick={() => onSelect({ itineraryId: itinerary.id, request: query!, selection: resource.value!.selection, criteria: resource.value!.criteria, leg, flight: f })}>Continue with this flight</Button> : <LinkButton href={itineraryFlightPath({ itineraryId: itinerary.id, request: query!, selection: resource.value!.selection, criteria: resource.value!.criteria, leg, flight: f })}>{resource.value!.inbound ? "Select round-trip flights for this route" : "Continue with this flight"}</LinkButton>}</article>)}<Pagination meta={results.meta} onPageChange={(page) => setQuery((q) => ({ ...q!, [leg === "outbound" ? "page" : "returnPage"]: String(page) }))} /></section>; })}
      <p className="muted">Search fares do not confirm a booking. Continue to choose cabins and verify current availability.</p>
    </section>}
  </section>;
}
