import { safeReturnUrl } from "../auth/routes";
import { isBookingType, isId, type BookingType } from "./contracts";

export function checkoutReturn(value?: string | null): string {
  const safe = safeReturnUrl(value, "/my");
  let pathname = safe.split(/[?#]/)[0];
  try { for (let step = 0; step < 3; step++) pathname = decodeURIComponent(pathname); } catch { return "/my"; }
  return /^\/(checkout|payments|refunds)(\/|$)/.test(pathname) ? "/my" : safe;
}
export function checkoutPath(type: BookingType, bookingId: string, returnTo?: string): string {
  if (!isBookingType(type) || !isId(bookingId)) throw new Error("A flight/hotel booking and valid booking ID are required.");
  return `/checkout/${type}/${bookingId.toLowerCase()}${returnTo ? `?returnTo=${encodeURIComponent(checkoutReturn(returnTo))}` : ""}`;
}
export function bookingApiPath(type: BookingType, bookingId: string): string {
  if (!isBookingType(type) || !isId(bookingId)) throw new Error("Invalid booking.");
  return `/${type}-bookings/${bookingId.toLowerCase()}`;
}
