export const bookingGroups = ["Upcoming", "Past", "Cancelled"] as const;
export type BookingGroup = (typeof bookingGroups)[number];

export interface FlightBooking {
  id: string;
  reference: string | null;
  paymentId?: string | null;
  status: "Pending Payment" | "Confirmed" | "Completed" | "Expired" | "Cancelled";
  segments: {
    flightId: string;
    airlineName: string;
    flightNumber: string;
    departureAirportCode: string;
    arrivalAirportCode: string;
    departureAt: string;
    arrivalAt: string;
    departureLocalDate: string;
    cabinCategory: string;
    seatsReserved: number;
    segmentTotalMinor: number;
  }[];
  passengers: {
    fullName: string;
    passengerType: "Adult" | "Child" | "Infant";
    extraBags: number;
    extraBaggageFeeMinor: number;
  }[];
  totalAmountMinor: number;
  currency: "USD";
  holdExpiresAt: string;
  cancelledAt: string | null;
  refundPreview: { refundPercent: number; refundMinor: number } | null;
  refundMinor: number | null;
}

export function bookingGroup(value: string | null): BookingGroup {
  return bookingGroups.find((group) => group === value) ?? "Upcoming";
}

export function bookingPage(value: string | null) {
  const page = Number(value ?? 1);
  return Number.isSafeInteger(page) && page >= 1 && page <= Math.floor(Number.MAX_SAFE_INTEGER / 10) ? page : 1;
}

export function bookingsUrl(group: BookingGroup, page = 1) {
  const query = new URLSearchParams({ group });
  if (page > 1) query.set("page", String(page));
  return `/my/flight-bookings?${query}`;
}
