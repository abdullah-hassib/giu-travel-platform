import type { PageResult } from "@/lib/api/contracts";

export const cabinCategories = ["Economy", "Premium Economy", "Business", "First"] as const;

export interface Airport {
  iata_code: string;
  name: string;
  time_zone: string;
}

export interface Flight {
  id: string;
  flightNumber: string;
  status: "Scheduled" | "Cancelled" | "Departed";
  airline: { name: string };
  departureAirport: Airport;
  arrivalAirport: Airport;
  departureAt: string;
  arrivalAt: string;
  departureLocalDateTime: string;
  durationMinutes: number;
  cabins: {
    category: string;
    availableSeats: number;
    freeBags: number;
    maxWeightPerBag: number;
    pricePerSeatMinor: number;
    totalAmountMinor: number;
  }[];
  currency: "USD";
  extraBagPriceMinor: number | null;
  maxExtraBags: number | null;
  cancellationPolicy: { daysBeforeDeparture: number; refundPercentage: number }[];
}

export interface FlightResults {
  outbound: PageResult<Flight>;
  inbound: PageResult<Flight> | null;
}

export interface FlightSelection {
  flightId: string;
  cabinCategory: string;
  departureAt: string;
  arrivalAt: string;
}

export function bookingUrl(search: string, outbound: FlightSelection, inbound?: FlightSelection) {
  const params = new URLSearchParams(search);
  params.set("flightId", outbound.flightId);
  params.set("outboundCabin", outbound.cabinCategory);
  if (inbound) {
    params.set("returnFlightId", inbound.flightId);
    params.set("returnCabinCategory", inbound.cabinCategory);
  }
  return `/flights/book?${params}`;
}
