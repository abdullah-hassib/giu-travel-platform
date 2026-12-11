import type { PageResult } from "@/lib/api/contracts";

export interface BaggagePolicy {
  extraBagPrice: number;
  maxExtraBags: number;
}

export interface CancellationTier {
  daysBeforeDeparture: number;
  refundPercentage: number;
}

export interface AssignedAirline {
  id: string;
  name: string;
  code: string;
  logoUrl: string;
  status: "active" | "deactivated";
  baggagePolicy?: BaggagePolicy;
  cancellationPolicy: CancellationTier[];
}

export interface AssignedFlight {
  id: string;
  flightNumber: string;
  departureAirportId: string;
  arrivalAirportId: string;
  departureAt: string;
  arrivalAt: string;
  departureLocalDate: string;
  status: "Scheduled" | "Departed" | "Cancelled";
  cabins: {
    category: string;
    totalSeats: number;
    bookedSeats: number;
    heldSeats: number;
    price: number;
  }[];
}

export interface FlightRosterBooking {
  bookingId: string;
  reference: string;
  passengerNames: string[];
  cabinCategory: string;
  seatsReserved: number;
  status: "Confirmed" | "Cancelled";
}

export interface FlightRoster extends PageResult<FlightRosterBooking> {
  flight: Pick<AssignedFlight, "id" | "flightNumber" | "status" | "departureAt" | "arrivalAt"> & {
    cabins: {
      category: string;
      totalSeats: number;
      bookedSeats: number;
      heldSeats: number;
      availableSeats: number;
    }[];
  };
}

export interface FlightCancellation {
  flight: AssignedFlight;
  cancelledBookings: number;
  expiredHolds: number;
}
