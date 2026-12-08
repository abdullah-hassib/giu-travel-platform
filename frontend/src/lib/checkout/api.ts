import { api } from "../api/client";
import { parseBooking, parsePayment, parseReview, type BookingType, type CheckoutSnapshot } from "./contracts";
import { bookingApiPath } from "./navigation";
import { checkSnapshot } from "./state";

export async function loadCheckout(type: BookingType, id: string, paymentId?: string, signal?: AbortSignal): Promise<CheckoutSnapshot> {
  const [booking, review, payment] = await Promise.all([
    api.request<unknown>(bookingApiPath(type, id), { signal }).then((value) => parseBooking(value, type)),
    api.request<unknown>(`/bookings/${type}/${id}/policies`, { signal }).then(parseReview),
    paymentId ? api.request<unknown>(`/payments/${paymentId}`, { signal }).then(parsePayment) : Promise.resolve(null),
  ]);
  if (paymentId && payment?.id !== paymentId) throw new Error("The service returned a different payment. Refresh before continuing.");
  return checkSnapshot({ booking, review, payment }, type, id);
}
