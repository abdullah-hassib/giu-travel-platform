import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { BOOKING_TYPES, BOOKING_STATES, PAYMENT_STATES, parseAttempt, parsePayment, parseReview, parseBooking, type Booking, type Payment } from "../src/lib/checkout/contracts";
import { checkoutPath, checkoutReturn, bookingApiPath } from "../src/lib/checkout/navigation";
import { canPay, settlementConfirmed, checkSnapshot, usd } from "../src/lib/checkout/state";
import { testPublishableKey } from "../src/lib/checkout/stripe";

const id = "507f1f77bcf86cd799439101";
const booking: Booking = { id, status: "Pending Payment", amountMinor: 10000, currency: "USD", reference: null, holdExpiresAt: "2030-01-01T00:00:00.000Z" };
const payment: Payment = { id: "507f1f77bcf86cd799439102", bookingId: id, bookingType: "flight", amountMinor: 10000, currency: "USD", status: "requires_payment_method", fulfillment: "pending", stripePaymentId: "pi_Test", holdExpiresAt: booking.holdExpiresAt!, policiesAcceptedAt: "2026-01-01T00:00:00Z", refunds: [] };
const review = { bookingType: "flight", bookingId: id, providerId: "507f1f77bcf86cd799439100", amountMinor: 10000, currency: "USD", holdExpiresAt: booking.holdExpiresAt, policyToken: "a".repeat(64), canAccept: true, accepted: false, acceptedAt: null, policies: { type: "flight", cancellation: [{ daysBefore: 1, refundPercent: 50 }], baggage: [] } };

test("shared checkout path validates types/IDs and internal return destinations", () => {
  expect(checkoutPath("hotel", id.toUpperCase(), "/my?tab=bookings")).toBe(`/checkout/hotel/${id}?returnTo=%2Fmy%3Ftab%3Dbookings`);
  expect(bookingApiPath("flight", id)).toBe(`/flight-bookings/${id}`);
  expect(() => checkoutPath("flight", "not-id")).toThrow();
  for (const url of ["//evil.test", "https://evil.test", "/%2f%2fevil.test", "/api/payments", "/checkout/flight/id", "/payments/id", "/refunds/id"]) expect(checkoutReturn(url)).toBe("/my");
});
test("Stripe client success is never sufficient for confirmed fulfillment", () => {
  expect(settlementConfirmed({ ...payment, status: "succeeded" }, booking)).toBe(false);
  expect(settlementConfirmed({ ...payment, status: "succeeded", fulfillment: "confirmed" }, booking)).toBe(false);
  expect(settlementConfirmed({ ...payment, status: "succeeded", fulfillment: "confirmed" }, { ...booking, status: "Confirmed" })).toBe(true);
  expect(settlementConfirmed({ ...payment, status: "succeeded", fulfillment: "expired" }, { ...booking, status: "Confirmed" })).toBe(false);
});
test("expiry/terminal/processing states cannot be charged or retried", () => {
  expect(canPay(booking, payment, Date.parse("2027-01-01"))).toBe(true);
  expect(canPay(booking, payment, Date.parse("2031-01-01"))).toBe(false);
  for (const status of ["processing", "requires_capture", "canceled", "succeeded", "creating"] as const) expect(canPay(booking, { ...payment, status })).toBe(false);
  for (const status of ["Confirmed", "Completed", "Cancelled", "Expired"] as const) expect(canPay({ ...booking, status }, payment)).toBe(false);
});
test("changed amount, deadline, ownership references or currency fail closed", () => {
  const parsed = parseReview(review);
  expect(() => checkSnapshot({ booking, review: { ...parsed, amountMinor: 12000 }, payment }, "flight", id)).toThrow();
  expect(() => checkSnapshot({ booking, review: { ...parsed, holdExpiresAt: "2030-01-02" }, payment }, "flight", id)).toThrow();
  expect(() => checkSnapshot({ booking, review: parsed, payment: { ...payment, bookingType: "hotel" } }, "flight", id)).toThrow();
  expect(() => parseReview({ ...review, currency: "EUR" })).toThrow();
  expect(() => parsePayment({ ...payment, amountMinor: 1.5 })).toThrow();
});
test("parsers retain only documented fields, accept null secrets and handle hotel projection", () => {
  expect(parseAttempt({ payment, clientSecret: null })).toEqual({ payment, clientSecret: null });
  expect(parsePayment({ ...payment, clientSecret: "must-not-project", userId: "private" })).toEqual(payment);
  expect(parseBooking({ ...booking, totalMinor: 10000, guestName: "not needed" }, "hotel")).toEqual(booking);
  expect(() => parseReview({ ...review, policyToken: "invented" })).toThrow();
  expect(() => parsePayment({ ...payment, refunds: [{ id: "wrong" }] })).toThrow();
  expect(usd(12345)).toBe("$123.45");
});
test("only a test-mode publishable key is accepted by the client loader", () => {
  expect(testPublishableKey(undefined)).toBeNull(); expect(testPublishableKey("pk_live_NotAllowed")).toBeNull();
  expect(testPublishableKey("sk_test_NotAllowed")).toBeNull(); expect(testPublishableKey("whsec_NotAllowed")).toBeNull();
  expect(testPublishableKey("pk_test_ControlledOnly")).toBe("pk_test_ControlledOnly");
});
test("public frontend enums and transport bodies remain grounded in actual backend contracts", () => {
  const adapter = readFileSync("../backend/src/modules/payments/booking-payment.adapter.ts", "utf8");
  const status = readFileSync("../backend/src/modules/payments/stripe-intent-status.ts", "utf8");
  const dto = readFileSync("../backend/src/modules/payments/dto/payment.dto.ts", "utf8");
  const policies = readFileSync("../backend/src/modules/payments/dto/booking-policies.dto.ts", "utf8");
  for (const code of [...BOOKING_TYPES, ...BOOKING_STATES]) expect(adapter).toContain(`'${code}'`);
  for (const code of PAYMENT_STATES.filter((state) => state !== "creating")) expect(status).toContain(`'${code}'`);
  for (const field of ["bookingType", "bookingId", "fulfillment", "clientSecret", "policiesAcceptedAt", "refunds"]) expect(dto).toContain(field);
  expect(policies).toContain("@Length(64, 64)"); expect(policies).toContain("@Equals(true)");
});
