"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { checkoutPath } from "@/lib/checkout/navigation";
import { isId } from "@/lib/checkout/contracts";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { saveDownload } from "@/lib/api/save-download";
import { fare } from "../../../flights/flight-summary";
import styles from "../../../flights/flights.module.css";
import { bookingGroup, bookingPage, bookingsUrl, type FlightBooking } from "../booking-contracts";

const utcTime = new Intl.DateTimeFormat("en", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });

function BookingTime({ instant }: { instant: string }) {
  return <time dateTime={instant}>{utcTime.format(new Date(instant))} UTC</time>;
}

export function BookingDetail({ id }: { id: string }) {
  const params = useSearchParams();
  const back = bookingsUrl(bookingGroup(params.get("group")), bookingPage(params.get("page")));
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ key: string; booking?: FlightBooking; error?: string; unavailable?: boolean }>();
  const [action, setAction] = useState<"ticket" | "checking" | "cancelling">();
  const [cancellation, setCancellation] = useState<{ key: string; preview: NonNullable<FlightBooking["refundPreview"]> }>();
  const [feedback, setFeedback] = useState<{ id: string; success?: boolean; message: string }>();
  const key = `${id}-${attempt}`;
  const validId = /^[a-f\d]{24}$/i.test(id);

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    api.request<FlightBooking>(`/flight-bookings/${encodeURIComponent(id)}`, { signal: controller.signal }).then(
      (booking) => { if (!controller.signal.aborted) setResponse({ key, booking }); },
      (error) => {
        if (!controller.signal.aborted) setResponse({
          key, error: errorMessage(error),
          unavailable: error instanceof ApiError && [400, 403, 404].includes(error.status),
        });
      },
    );
    return () => controller.abort();
  }, [id, key, validId]);

  const current = response?.key === key ? response : undefined;
  const booking = current?.booking;
  const unavailable = !validId || current?.unavailable;
  const confirmation = cancellation?.key === key ? cancellation.preview : undefined;
  const notice = feedback?.id === id ? feedback : undefined;
  const endpoint = `/flight-bookings/${encodeURIComponent(id)}`;

  async function downloadTicket() {
    if (action || !booking || !["Confirmed", "Completed"].includes(booking.status)) return;
    setFeedback(undefined);
    setAction("ticket");
    try {
      const pdf = await api.downloadPdf(`${endpoint}/e-ticket`);
      saveDownload(pdf, `flight-${id}-eticket.pdf`);
    } catch (error) {
      setFeedback({ id, message: errorMessage(error) });
    } finally {
      setAction(undefined);
    }
  }

  async function reviewCancellation() {
    if (action || !booking?.refundPreview) return;
    setFeedback(undefined);
    setAction("checking");
    try {
      const latest = await api.request<FlightBooking>(endpoint);
      setResponse({ key, booking: latest });
      if (latest.status === "Confirmed" && latest.refundPreview) {
        setCancellation({ key, preview: latest.refundPreview });
      } else {
        setFeedback({ id, message: "This booking is no longer eligible for cancellation." });
      }
    } catch (error) {
      setFeedback({ id, message: errorMessage(error) });
    } finally {
      setAction(undefined);
    }
  }

  async function cancelBooking() {
    if (action || !confirmation) return;
    setAction("cancelling");
    try {
      const latest = await api.request<FlightBooking>(`${endpoint}/cancel`, { method: "POST", json: {} });
      setResponse({ key, booking: latest });
      setFeedback({ id, success: true, message: "Your flight booking was cancelled." });
    } catch (error) {
      setFeedback({ id, message: errorMessage(error) });
      retry((count) => count + 1);
    } finally {
      setCancellation(undefined);
      setAction(undefined);
    }
  }

  return <>
    <div className={styles.heading}><LinkButton href={back} variant="secondary">Back to flight bookings</LinkButton></div>
    {!current && !unavailable && <Skeleton label="Loading flight booking" />}
    {unavailable && <PageState title="Flight booking unavailable" description="Open a booking from your flight bookings list." />}
    {current?.error && !unavailable && <PageState title="Flight booking could not be loaded" description={current.error}
      action={<Button onClick={() => retry((count) => count + 1)}>Try again</Button>} />}
    {booking && <article className={styles.panel}>
      <header>
        <h1>{booking.reference ? `Booking ${booking.reference}` : "Flight booking details"}</h1>
        <p className="muted">{booking.status}</p>
      </header>
      {booking.status === "Pending Payment" && <Alert>Seat hold expires <BookingTime instant={booking.holdExpiresAt} />.</Alert>}
      <section>
        <h2>Flights</h2>
        <ul className={styles.cabins}>{booking.segments.map((leg) => <li key={leg.flightId}>
          <strong>{leg.departureAirportCode} to {leg.arrivalAirportCode}</strong>
          <span>{leg.airlineName} {leg.flightNumber} · {leg.cabinCategory}</span>
          <span>Departs <BookingTime instant={leg.departureAt} /></span>
          <span>Arrives <BookingTime instant={leg.arrivalAt} /></span>
          <span>{leg.seatsReserved} {leg.seatsReserved === 1 ? "seat" : "seats"} · {fare(leg.segmentTotalMinor, booking.currency)}</span>
        </li>)}</ul>
      </section>
      <section>
        <h2>Passengers</h2>
        <ul className={styles.cabins}>{booking.passengers.map((passenger, index) => <li key={index}>
          <strong>{passenger.fullName}</strong>
          <span>{passenger.passengerType} · {passenger.extraBags} extra {passenger.extraBags === 1 ? "bag" : "bags"}</span>
          {passenger.extraBags > 0 && <span>Extra baggage {fare(passenger.extraBaggageFeeMinor, booking.currency)}</span>}
        </li>)}</ul>
      </section>
      <p><strong>Total {fare(booking.totalAmountMinor, booking.currency)}</strong></p>
      {booking.refundPreview && <Alert title="Cancellation refund estimate">
        {fare(booking.refundPreview.refundMinor, booking.currency)} ({booking.refundPreview.refundPercent}%).
      </Alert>}
      {booking.cancelledAt && <p>Cancelled <BookingTime instant={booking.cancelledAt} />.</p>}
      {booking.refundMinor !== null && <p>Recorded refund amount {fare(booking.refundMinor, booking.currency)}.</p>}
      {notice && <Alert tone={notice.success ? "success" : "error"}>{notice.message}</Alert>}
      <div className="actions">
        {booking.status === "Pending Payment" && isId(booking.id) && <LinkButton href={checkoutPath("flight", booking.id, `/my/flight-bookings/${booking.id}`)}>Continue to checkout</LinkButton>}
        {booking.paymentId && isId(booking.paymentId) && <LinkButton variant="secondary" href={`/payments/${booking.paymentId}`}>Payment and refund status</LinkButton>}
        {["Confirmed", "Completed"].includes(booking.status) && <Button type="button" variant="secondary"
          pending={action === "ticket"} disabled={!!action} onClick={() => void downloadTicket()}>Download e-ticket (PDF)</Button>}
        {booking.status === "Confirmed" && booking.refundPreview && <Button type="button" variant="danger"
          pending={action === "checking"} disabled={!!action} onClick={() => void reviewCancellation()}>Cancel booking</Button>}
      </div>
      <ConfirmDialog open={!!confirmation} title="Cancel this flight booking?" confirmLabel="Confirm cancellation"
        pending={action === "cancelling"} onConfirm={() => void cancelBooking()} onCancel={() => setCancellation(undefined)}>
        <p>This cancels all flights and passengers on the booking.</p>
        {confirmation && <p>Estimated refund {fare(confirmation.refundMinor, booking.currency)} ({confirmation.refundPercent}%).</p>}
      </ConfirmDialog>
    </article>}
  </>;
}
