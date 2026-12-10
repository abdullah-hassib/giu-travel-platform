"use client";

import Link from "next/link";
import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { BookingStatus } from "@/components/hotels/hotel-ui";
import { HoldTimer } from "@/components/hotels/hold-timer";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { checkoutPath } from "@/lib/checkout/navigation";
import { useResource } from "@/lib/itineraries/use-resource";
import { asBooking, BOOKING_GROUPS, dateLabel, isId, money, partyLabel, plural, stayLabel, type HotelBooking } from "@/lib/hotels/contracts";
import { HouseRules } from "../../../hotels/[hotelId]/hotel-detail";
import { listUrl } from "../hotel-booking-list";
import { BookingReview } from "./booking-review";
import styles from "../../../hotels/hotels.module.css";

export function HotelBookingDetail({ id }: { id: string }) {
  const params = useSearchParams();
  const group = BOOKING_GROUPS.find((value) => value === params.get("group")) ?? "upcoming";
  const back = listUrl(group, Number(params.get("page")) || 1);
  const loaded = useResource(isId(id) ? `/hotel-bookings/${id}` : null, asBooking);
  // After cancel/re-check we show the server's newer copy; "check again" drops it and reloads.
  const [latest, setLatest] = useState<HotelBooking>();
  const booking = latest?.id === id ? latest : loaded.value;
  const reload = () => { setLatest(undefined); loaded.refresh(); };

  if (!isId(id)) return <PageState title="Reservation not found" action={<LinkButton href={back}>My hotel stays</LinkButton>} />;
  if (!booking && loaded.loading) return <Skeleton label="Loading reservation" />;
  if (loaded.error || !booking) return <PageState title="Reservation unavailable" description={loaded.error || "It may not exist or may not be yours."}
    action={<><Button onClick={reload}>Try again</Button><LinkButton variant="secondary" href={back}>My hotel stays</LinkButton></>} />;

  return <article className="admin-page" aria-labelledby="booking-title">
    <Link className="text-link" href={back}>← My hotel stays</Link>
    <header className="admin-heading">
      <BookingStatus status={booking.status} />
      <h1 id="booking-title">{booking.hotel.name}</h1>
      <p className="muted">{booking.reference ? `Booking reference ${booking.reference}` : "No reference yet: one is issued once payment is confirmed."}</p>
    </header>

    <StatusPanel booking={booking} onRefresh={reload} onChange={setLatest} />

    <section className={styles.panel} aria-labelledby="stay-title">
      <h2 id="stay-title">The stay</h2>
      <dl className={styles.facts}>
        <div><dt>Dates</dt><dd>{stayLabel(booking.checkIn, booking.checkOut)} ({plural(booking.nights, "night")})</dd></div>
        <div><dt>Guests</dt><dd>{partyLabel(booking.guests)}</dd></div>
        {booking.rooms.map((room) => <div key={room.roomId}>
          <dt>{room.name} · {room.type}<br /><small>{partyLabel({ adults: room.adults, children: room.childrenAges.length })}{room.childrenAges.length ? ` (ages ${room.childrenAges.join(", ")})` : ""}</small></dt>
          <dd>{money(room.pricePerNightMinor, booking.currency)} × {booking.nights} = {money(room.subtotalMinor, booking.currency)}</dd>
        </div>)}
        <div><dt>Total</dt><dd><strong>{money(booking.totalMinor, booking.currency)}</strong></dd></div>
        <div><dt>Booked on</dt><dd>{dateLabel(booking.createdAt)}</dd></div>
      </dl>
      <Link className="text-link" href={`/hotels/${booking.hotel.id}`}>Hotel page ↗</Link>
    </section>

    <section className={styles.panel} aria-labelledby="policy-title">
      <h2 id="policy-title">Policies you booked under</h2>
      <HouseRules hotel={booking.policies} />
    </section>

    {booking.status === "Completed" && <BookingReview bookingId={booking.id} />}
  </article>;
}

function StatusPanel({ booking, onRefresh, onChange }: { booking: HotelBooking; onRefresh: () => void; onChange: (booking: HotelBooking) => void }) {
  const [confirming, setConfirming] = useState<HotelBooking["cancellation"]>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // HTL-21: re-read the booking so the dialog shows today's server estimate, not an old one.
  async function reviewCancellation() {
    setPending(true); setError(""); setNotice("");
    try {
      const fresh = await api.request<HotelBooking>(`/hotel-bookings/${booking.id}`);
      onChange(fresh);
      if (fresh.status === "Confirmed" && fresh.cancellation?.cancellable) setConfirming(fresh.cancellation);
      else setNotice("This reservation can no longer be cancelled.");
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }

  async function cancel() {
    setPending(true); setError("");
    try {
      const cancelled = await api.request<HotelBooking>(`/hotel-bookings/${booking.id}/cancel`, { method: "POST" });
      onChange(cancelled); setConfirming(null);
      setNotice(cancelled.cancellation?.refundMinor ? `Cancelled. A refund of ${money(cancelled.cancellation.refundMinor, cancelled.currency)} was created for your payment.` : "Cancelled. No refund applies under the hotel’s policy.");
    } catch (failure) {
      setError(failure instanceof ApiError && failure.status === 409 ? `${failure.message} Nothing was changed.` : errorMessage(failure));
    } finally { setPending(false); }
  }

  return <section className={styles.panel} aria-labelledby="status-title">
    <h2 id="status-title">Status</h2>
    {notice && <Alert tone="success">{notice}</Alert>}
    {error && !confirming && <Alert tone="error">{error}</Alert>}
    {booking.status === "Pending Payment" && <div className={styles.hold}>
      <strong>Waiting for payment</strong>
      {booking.holdExpiresAt && <HoldTimer expiresAt={booking.holdExpiresAt} />}
      <p>Your rooms are held, not booked. The stay is confirmed only after the payment provider confirms your payment.</p>
      <div className="actions">
        <LinkButton href={checkoutPath("hotel", booking.id, `/my/hotel-bookings/${booking.id}`)}>Continue to checkout</LinkButton>
        <Button variant="secondary" onClick={onRefresh}>I’ve paid: check again</Button>
      </div>
    </div>}
    {booking.status === "Confirmed" && <p>Confirmed. Check in from {booking.policies.checkInTime} on {dateLabel(booking.checkIn)}.</p>}
    {booking.status === "Expired" && <Alert title="This hold expired">The reservation was not confirmed and the rooms were released. <Link className="text-link" href={`/hotels/${booking.hotel.id}?checkIn=${booking.checkIn}&checkOut=${booking.checkOut}`}>Search these dates again ↗</Link></Alert>}
    {booking.status === "Completed" && <p>Stay completed. Thanks for travelling with us.</p>}
    {booking.status === "Cancelled" && booking.cancellation && <p>
      Cancelled{booking.cancellation.cancelledAt ? ` on ${dateLabel(booking.cancellation.cancelledAt)}` : ""}.
      {booking.cancellation.refundMinor > 0 ? ` Refund: ${booking.cancellation.refundPercent}% (${money(booking.cancellation.refundMinor, booking.currency)}).` : " No refund applied."}
    </p>}
    {booking.status === "Confirmed" && booking.cancellation?.cancellable && <div className="actions">
      <span className="muted">Cancelling today: {booking.cancellation.refundPercent}% refund ({money(booking.cancellation.refundMinor, booking.currency)}).</span>
      <Button variant="danger" pending={pending && !confirming} onClick={() => void reviewCancellation()}>Cancel reservation</Button>
    </div>}
    {booking.status === "Confirmed" && !booking.cancellation?.cancellable && <p className="muted">Cancellation closes on the check-in date.</p>}

    <ConfirmDialog open={!!confirming} title="Cancel the whole reservation?" confirmLabel="Yes, cancel it" pending={pending}
      onCancel={() => { setConfirming(null); setError(""); }} onConfirm={() => void cancel()}>
      <p>All {plural(booking.rooms.length, "room")} at {booking.hotel.name} are cancelled together. Single rooms can’t be cancelled.</p>
      {confirming && <p style={{ marginTop: 12 }}><strong>{confirming.refundPercent > 0 ? `Refund: ${confirming.refundPercent}% = ${money(confirming.refundMinor, booking.currency)}` : "No refund applies today."}</strong> Calculated by the server from the hotel’s tiers on your full total.</p>}
      {error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </section>;
}
