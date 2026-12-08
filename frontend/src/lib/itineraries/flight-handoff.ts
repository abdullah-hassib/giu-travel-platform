import type { FlightHandoff } from "./search-contracts";

// The derived search may span several destination airports. The selected leg
// determines the exact route; round trips are selected again as a valid pair.
export function itineraryFlightPath(context: FlightHandoff): string {
  const { criteria, request, leg, flight } = context;
  const params = new URLSearchParams({
    departureAirportCode: criteria.departureAirportCode,
    arrivalAirportCode: leg === "outbound" ? flight.arrivalAirport.iata_code : flight.departureAirport.iata_code,
    departureDate: criteria.departureDate,
    passengers: String(criteria.passengers),
    children: String(criteria.children),
    infants: String(criteria.infants),
  });
  for (const key of ["cabinCategory", "minPriceMinor", "maxPriceMinor", "sortBy", "order"]) {
    if (request[key]) params.set(key, request[key]);
  }
  if (criteria.returnDate) {
    params.set("returnDate", criteria.returnDate);
    return `/flights?${params}`;
  }
  return `/flights/${encodeURIComponent(flight.id)}?${params}`;
}
