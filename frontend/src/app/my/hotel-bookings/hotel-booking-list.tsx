"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { PageState, Skeleton } from "@/components/ui/status";
import { BookingStatus } from "@/components/hotels/hotel-ui";
import { useResource } from "@/lib/itineraries/use-resource";
import { asBookings, BOOKING_GROUPS, money, partyLabel, plural, stayLabel, type BookingGroup } from "@/lib/hotels/contracts";
import styles from "../../hotels/hotels.module.css";

const LABELS: Record<BookingGroup, string> = { upcoming: "Upcoming", past: "Past", cancelled: "Cancelled" };

export function listUrl(group: BookingGroup, page = 1) {
  return `/my/hotel-bookings?group=${group}${page > 1 ? `&page=${page}` : ""}`;
}

export function HotelBookingList() {
  const params = useSearchParams();
  const router = useRouter();
  const group = BOOKING_GROUPS.find((value) => value === params.get("group")) ?? "upcoming";
  const page = Math.max(1, Number.parseInt(params.get("page") ?? "1", 10) || 1);
  // HTL-20: the backend groups Pending Payment/Confirmed as upcoming, Completed/Expired as past.
  const bookings = useResource(`/hotel-bookings?group=${group}&page=${page}`, asBookings);

  return <>
    <nav className={styles.tabs} aria-label="Reservation groups">
      {BOOKING_GROUPS.map((value) => <LinkButton key={value} href={listUrl(value)} variant={value === group ? "primary" : "secondary"}
        aria-current={value === group ? "page" : undefined}>{LABELS[value]}</LinkButton>)}
    </nav>
    {bookings.loading && <Skeleton label={`Loading ${LABELS[group].toLowerCase()} reservations`} />}
    {bookings.error && <PageState title="Reservations could not be loaded" description={bookings.error} action={<Button onClick={bookings.refresh}>Try again</Button>} />}
    {bookings.value?.data.length === 0 && <PageState title={`No ${LABELS[group].toLowerCase()} hotel stays`}
      action={group === "upcoming" ? <LinkButton href="/hotels">Find a hotel</LinkButton> : page > 1 ? <LinkButton variant="secondary" href={listUrl(group)}>First page</LinkButton> : undefined} />}
    {bookings.value && bookings.value.data.length > 0 && <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {bookings.value.data.map((booking) => <li key={booking.id} className={styles.bookingRow}>
        <div>
          <BookingStatus status={booking.status} />
          <h2><Link href={`/my/hotel-bookings/${booking.id}?group=${group}&page=${page}`}>{booking.hotel.name}</Link></h2>
          <p>{booking.reference ? `Ref. ${booking.reference} · ` : ""}{stayLabel(booking.checkIn, booking.checkOut)} · {plural(booking.nights, "night")}</p>
          <p>{booking.rooms.map((room) => room.name).join(", ")} · {partyLabel(booking.guests)}</p>
        </div>
        <div className={styles.bookingSide}>
          <strong className={styles.serif} style={{ fontSize: "1.4rem" }}>{money(booking.totalMinor, booking.currency)}</strong>
          <LinkButton variant="secondary" href={`/my/hotel-bookings/${booking.id}?group=${group}&page=${page}`} aria-label={`Open reservation at ${booking.hotel.name}`}>Details</LinkButton>
        </div>
      </li>)}
    </ul>}
    {bookings.value && <Pagination meta={bookings.value.meta} onPageChange={(next) => router.push(listUrl(group, next))} />}
  </>;
}
