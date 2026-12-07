export const BOOKING_TYPES = ["flight", "hotel"] as const;
export type BookingType = (typeof BOOKING_TYPES)[number];
export const BOOKING_STATES = ["Pending Payment", "Confirmed", "Completed", "Cancelled", "Expired"] as const;
export type BookingState = (typeof BOOKING_STATES)[number];
export const PAYMENT_STATES = ["creating", "requires_payment_method", "requires_confirmation", "requires_action", "processing", "requires_capture", "canceled", "succeeded"] as const;
export type PaymentState = (typeof PAYMENT_STATES)[number];
export interface Booking { id: string; status: BookingState; amountMinor: number; currency: "USD"; holdExpiresAt: string | null; reference: string | null }
export interface CancellationTier { daysBefore: number; refundPercent: number }
export interface BaggagePolicy { segmentId: string; cabin: string; freeBagCount: number; maxWeightKg: number; extraBagPriceMinor: number; maxExtraBags: number }
export type Policies = { type: "flight"; cancellation: CancellationTier[]; baggage: BaggagePolicy[] } |
  { type: "hotel"; cancellation: CancellationTier[]; checkInTime: string; checkOutTime: string };
export interface PolicyReview { bookingType: BookingType; bookingId: string; providerId: string; amountMinor: number; currency: "USD"; holdExpiresAt: string; policyToken: string; policies: Policies; canAccept: boolean; accepted: boolean; acceptedAt: string | null }
export const REFUND_STATES = ["Pending", "Refunded", "Failed"] as const;
export const REFUND_REASONS = ["user_cancellation", "provider_cancellation", "late_payment"] as const;
export interface Refund { id: string; paymentId: string; bookingId: string; bookingType: BookingType; amountMinor: number; currency: "USD"; status: (typeof REFUND_STATES)[number]; reason: (typeof REFUND_REASONS)[number] }
export interface Payment { id: string; bookingId: string; bookingType: BookingType; amountMinor: number; currency: "USD"; status: PaymentState; fulfillment: "pending" | "confirmed" | "expired"; stripePaymentId: string | null; holdExpiresAt: string; policiesAcceptedAt: string; refunds: Refund[] }
export interface PaymentAttempt { payment: Payment; clientSecret: string | null }
export interface CheckoutSnapshot { booking: Booking; review: PolicyReview; payment: Payment | null }

export const isId = (value: string): boolean => /^[a-f\d]{24}$/i.test(value);
export const isBookingType = (value: string): value is BookingType => BOOKING_TYPES.some((kind) => kind === value);
const object = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
const integer = (value: unknown): value is number => Number.isSafeInteger(value) && typeof value === "number" && value >= 0;
const date = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value));
const id = (value: unknown): value is string => typeof value === "string" && isId(value);
const unsupported = (): never => { throw new Error("The service returned an unsupported checkout response. Refresh before continuing."); };

export function parseBooking(value: unknown, type: BookingType): Booking {
  if (!object(value) || !id(value.id) || !BOOKING_STATES.some((state) => state === value.status) || value.currency !== "USD" ||
      !(value.reference === null || typeof value.reference === "string") || !(value.holdExpiresAt === null || date(value.holdExpiresAt))) return unsupported();
  const amountMinor = type === "flight" ? value.totalAmountMinor : value.totalMinor;
  if (!integer(amountMinor) || (value.status === "Pending Payment" && !date(value.holdExpiresAt))) return unsupported();
  return { id: value.id.toLowerCase(), status: value.status as BookingState, amountMinor, currency: "USD", reference: value.reference, holdExpiresAt: value.holdExpiresAt };
}
export function parseReview(value: unknown): PolicyReview {
  if (!object(value) || !id(value.bookingId) || !id(value.providerId) || typeof value.bookingType !== "string" || !isBookingType(value.bookingType) ||
      !integer(value.amountMinor) || value.currency !== "USD" || !date(value.holdExpiresAt) || typeof value.policyToken !== "string" || !/^[a-f\d]{64}$/i.test(value.policyToken) ||
      typeof value.canAccept !== "boolean" || typeof value.accepted !== "boolean" || !(value.acceptedAt === null || date(value.acceptedAt)) || !object(value.policies) || value.policies.type !== value.bookingType) return unsupported();
  const policies = value.policies;
  if (!Array.isArray(policies.cancellation)) return unsupported();
  const cancellation = policies.cancellation.map((tier: unknown) => {
    if (!object(tier) || !integer(tier.daysBefore) || typeof tier.refundPercent !== "number" || !Number.isFinite(tier.refundPercent) || tier.refundPercent < 0 || tier.refundPercent > 100) return unsupported();
    return { daysBefore: tier.daysBefore, refundPercent: tier.refundPercent };
  });
  let parsed: Policies;
  if (policies.type === "hotel") {
    if (typeof policies.checkInTime !== "string" || typeof policies.checkOutTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(policies.checkInTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(policies.checkOutTime)) return unsupported();
    parsed = { type: "hotel", cancellation, checkInTime: policies.checkInTime, checkOutTime: policies.checkOutTime };
  } else {
    if (!Array.isArray(policies.baggage)) return unsupported();
    const baggage = policies.baggage.map((bag: unknown) => {
      if (!object(bag) || typeof bag.segmentId !== "string" || typeof bag.cabin !== "string" || !integer(bag.freeBagCount) || !integer(bag.extraBagPriceMinor) || !integer(bag.maxExtraBags) || typeof bag.maxWeightKg !== "number" || !Number.isFinite(bag.maxWeightKg) || bag.maxWeightKg < 0) return unsupported();
      return { segmentId: bag.segmentId, cabin: bag.cabin, freeBagCount: bag.freeBagCount, extraBagPriceMinor: bag.extraBagPriceMinor, maxExtraBags: bag.maxExtraBags, maxWeightKg: bag.maxWeightKg };
    });
    parsed = { type: "flight", cancellation, baggage };
  }
  return { bookingType: value.bookingType, bookingId: value.bookingId.toLowerCase(), providerId: value.providerId, amountMinor: value.amountMinor, currency: "USD", holdExpiresAt: value.holdExpiresAt, policyToken: value.policyToken, policies: parsed, accepted: value.accepted, canAccept: value.canAccept, acceptedAt: value.acceptedAt };
}
export function parseRefund(value: unknown): Refund {
  if (!object(value) || !id(value.id) || !id(value.paymentId) || !id(value.bookingId) || typeof value.bookingType !== "string" || !isBookingType(value.bookingType) || !integer(value.amountMinor) || value.currency !== "USD" || !REFUND_STATES.some((state) => state === value.status) || !REFUND_REASONS.some((reason) => reason === value.reason)) return unsupported();
  return { id: value.id.toLowerCase(), paymentId: value.paymentId.toLowerCase(), bookingId: value.bookingId.toLowerCase(), bookingType: value.bookingType, amountMinor: value.amountMinor, currency: "USD", status: value.status as Refund["status"], reason: value.reason as Refund["reason"] };
}
export function parsePayment(value: unknown): Payment {
  if (!object(value) || !id(value.id) || !id(value.bookingId) || typeof value.bookingType !== "string" || !isBookingType(value.bookingType) || !integer(value.amountMinor) || value.currency !== "USD" || !PAYMENT_STATES.some((state) => state === value.status) || !["pending", "confirmed", "expired"].includes(String(value.fulfillment)) || !(value.stripePaymentId === null || typeof value.stripePaymentId === "string") || !date(value.holdExpiresAt) || !date(value.policiesAcceptedAt) || !Array.isArray(value.refunds)) return unsupported();
  const refunds = value.refunds.map(parseRefund);
  if (refunds.some((refund) => refund.paymentId !== value.id || refund.bookingId !== value.bookingId || refund.bookingType !== value.bookingType)) return unsupported();
  return { id: value.id.toLowerCase(), bookingId: value.bookingId.toLowerCase(), bookingType: value.bookingType, amountMinor: value.amountMinor, currency: "USD", status: value.status as PaymentState, fulfillment: value.fulfillment as Payment["fulfillment"], stripePaymentId: value.stripePaymentId, holdExpiresAt: value.holdExpiresAt, policiesAcceptedAt: value.policiesAcceptedAt, refunds };
}
export function parseAttempt(value: unknown): PaymentAttempt {
  if (!object(value) || !(value.clientSecret === null || (typeof value.clientSecret === "string" && /^pi_[A-Za-z\d]+_secret_[A-Za-z\d]+$/.test(value.clientSecret)))) return unsupported();
  return { payment: parsePayment(value.payment), clientSecret: value.clientSecret };
}
