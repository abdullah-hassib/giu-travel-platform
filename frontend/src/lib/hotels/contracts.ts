// Response shapes of MK's NestJS hotel, booking and review endpoints
// (hotels.service hotelView, rooms.service roomView, booking-view.ts, reviews.service reviewView).
//
// BACKEND DEPENDENCY (same PR, commit "feat(backend): read endpoints the MK frontend needs"):
// these pages call two routes that are NOT in the M1 backend at release 37b32b2:
//   GET /api/hotels/assigned               -> moderator workspace (/moderator/hotel/*)
//   GET /api/hotel-bookings/:id/review     -> review section of /my/hotel-bookings/[id]
// Run the backend from this branch (or after it is merged into develop); an older backend
// answers 404 and those pages show their error state instead of the hotel/review.
import type { PageResult } from "../api/contracts";

export interface HotelImage { id: string; url: string }
export interface CancellationTier { daysBefore: number; refundPercent: number }

export interface AvailableRoom {
  id: string; name: string; type: string; beds: number; maxOccupancy: number;
  pricePerNightMinor: number; totalMinor: number; currency: string;
}

export interface Hotel {
  id: string; name: string; description?: string; address: string;
  cityId: string; countryCode: string; starRating: number; amenities: string[];
  images: HotelImage[]; checkInTime: string; checkOutTime: string;
  cancellationTiers: CancellationTier[]; active: boolean;
  averageRating: number | null; ratingCount: number;
  availableRooms?: AvailableRoom[]; // only when checkIn/checkOut were sent
}

export interface HotelResult {
  id: string; name: string; cityId: string; countryCode: string; address: string;
  starRating: number; image: string | null; averageRating: number | null; ratingCount: number;
  freeRooms: number; pricePerNightMinor: number; currency: string;
}

export const BOOKING_STATUSES = ["Pending Payment", "Confirmed", "Completed", "Cancelled", "Expired"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
export const BOOKING_GROUPS = ["upcoming", "past", "cancelled"] as const;
export type BookingGroup = (typeof BOOKING_GROUPS)[number];

export interface HotelBooking {
  id: string; reference: string | null; status: BookingStatus;
  hotel: { id: string; name: string }; guestName: string;
  checkIn: string; checkOut: string; nights: number;
  rooms: { roomId: string; name: string; type: string; adults: number; childrenAges: number[]; pricePerNightMinor: number; subtotalMinor: number }[];
  guests: { adults: number; children: number };
  totalMinor: number; currency: string; holdExpiresAt: string | null;
  policies: { checkInTime: string; checkOutTime: string; cancellationTiers: CancellationTier[] };
  // Set for Cancelled bookings (the refund given) and cancellable Confirmed ones (refund if cancelled today).
  cancellation: { cancellable: boolean; refundPercent: number; refundMinor: number; cancelledAt: string | null } | null;
  createdAt: string;
}

export interface Review {
  id: string; bookingId: string; hotelId: string; rating: number; comment: string;
  authorName: string; createdAt: string; updatedAt: string;
  reply: { comment: string; createdAt: string } | null;
  hidden?: boolean; // only on the owner's own copy
}
export interface ReviewsPage extends PageResult<Review> { averageRating: number | null; ratingCount: number }

export interface ManagedRoom {
  id: string; hotelId: string; name: string; type: string; beds: number; maxOccupancy: number;
  pricePerNightMinor: number; currency: string; active: boolean;
  availability: { from: string; to: string }[]; blocked: { from: string; to: string }[];
}

export type NightStatus = "Available" | "Booked" | "Blocked" | "Unavailable";
export interface RoomNights {
  roomId: string; name: string; active: boolean;
  nights: { date: string; status: NightStatus; bookingId?: string; reference?: string | null }[];
}

// useResource needs a stable reader per type; the backend is the authority on the data itself.
export const asHotel = (value: unknown) => value as Hotel;
export const asHotelResults = (value: unknown) => value as PageResult<HotelResult>;
export const asBooking = (value: unknown) => value as HotelBooking;
export const asBookings = (value: unknown) => value as PageResult<HotelBooking>;
export const asReviews = (value: unknown) => value as ReviewsPage;
export const asRooms = (value: unknown) => value as PageResult<ManagedRoom>;
export const asRoomNights = (value: unknown) => value as PageResult<RoomNights>;

export const isId = (value: string) => /^[a-f\d]{24}$/i.test(value);

/** Prices are stored in USD cents (PAY-04). */
export function money(minor: number, currency = "USD") {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(minor / 100);
}

// Stay dates are plain YYYY-MM-DD strings in UTC, like the backend's stay-rules.ts.
export function todayIso() { return new Date().toISOString().slice(0, 10); }
export function addDays(date: string, days: number) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
export function nightsBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
export const isDate = (value: string | null): value is string => !!value && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const dayFormat = new Intl.DateTimeFormat("en", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const shortDay = new Intl.DateTimeFormat("en", { timeZone: "UTC", day: "numeric", month: "short" });
export function dateLabel(date: string) { return dayFormat.format(new Date(`${date.slice(0, 10)}T00:00:00Z`)); }
export function stayLabel(checkIn: string, checkOut: string) {
  return `${shortDay.format(new Date(`${checkIn}T00:00:00Z`))} – ${dateLabel(checkOut)}`;
}
export function plural(count: number, word: string) { return `${count} ${word}${count === 1 ? "" : "s"}`; }
export function partyLabel(guests: { adults: number; children: number }) {
  const children = guests.children === 0 ? "" : guests.children === 1 ? ", 1 child" : `, ${guests.children} children`;
  return `${plural(guests.adults, "adult")}${children}`;
}

/** HTL-10/FLT-09 rule, used only to explain a policy; the server computes real refunds. */
export function tierText(tier: CancellationTier) {
  const when = tier.daysBefore === 0 ? "Before check-in day" : `${plural(tier.daysBefore, "day")} or more before check-in`;
  return `${when}: ${tier.refundPercent}% refund`;
}

/** Search state carried in the URL so search -> hotel -> back keeps the same dates and party. */
export const STAY_KEYS = ["checkIn", "checkOut", "guests", "rooms"] as const;
export function stayQuery(params: URLSearchParams) {
  const query = new URLSearchParams();
  for (const key of STAY_KEYS) { const value = params.get(key); if (value) query.set(key, value); }
  return query;
}
