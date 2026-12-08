import type { Booking, CheckoutSnapshot, Payment } from "./contracts";

export const usd = (minor: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(minor / 100);
export function canPay(booking: Booking, payment: Payment | null, now = Date.now()): boolean {
  return booking.status === "Pending Payment" && !!booking.holdExpiresAt && Date.parse(booking.holdExpiresAt) > now &&
    (!payment || (payment.fulfillment === "pending" && Date.parse(payment.holdExpiresAt) > now && ["requires_payment_method", "requires_confirmation", "requires_action"].includes(payment.status)));
}
export function settlementConfirmed(payment: Payment, booking: Booking): boolean {
  return payment.fulfillment === "confirmed" && payment.status === "succeeded" && ["Confirmed", "Completed"].includes(booking.status);
}
export function checkSnapshot(snapshot: CheckoutSnapshot, type: string, id: string): CheckoutSnapshot {
  const { booking, review, payment } = snapshot;
  if (booking.id !== id || review.bookingId !== id || review.bookingType !== type || review.amountMinor !== booking.amountMinor ||
      (booking.status === "Pending Payment" && Date.parse(review.holdExpiresAt) !== Date.parse(booking.holdExpiresAt ?? "")) ||
      (payment && (payment.bookingId !== id || payment.bookingType !== type || payment.amountMinor !== booking.amountMinor || Date.parse(payment.holdExpiresAt) !== Date.parse(review.holdExpiresAt)))) {
    throw new Error("The booking, price or hold changed. Review the latest booking before paying.");
  }
  return snapshot;
}
