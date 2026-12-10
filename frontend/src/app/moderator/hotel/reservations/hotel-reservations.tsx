"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { AssignedHotel, ModeratorHeading } from "@/components/hotels/assigned-hotel";
import { BookingStatus } from "@/components/hotels/hotel-ui";
import { useResource } from "@/lib/itineraries/use-resource";
import { asBookings, BOOKING_STATUSES, money, partyLabel, plural, stayLabel, type Hotel } from "@/lib/hotels/contracts";

export function HotelReservations() {
  return <AssignedHotel>{(hotel) => <Reservations hotel={hotel} />}</AssignedHotel>;
}

/** HTL-22: guest name, dates, rooms and status only; no contact or payment details are shown. */
function Reservations({ hotel }: { hotel: Hotel }) {
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ page: String(page) });
  if (status) query.set("status", status);
  const list = useResource(`/hotels/${hotel.id}/reservations?${query}`, asBookings);
  return <div className="admin-page">
    <ModeratorHeading title="Reservations" hotel={hotel}>Newest check-in first. Only reservations for your hotel are listed.</ModeratorHeading>
    <div className="admin-filters">
      <div className="field"><label htmlFor="reservation-status">Status</label>
        <select id="reservation-status" value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">All statuses</option>{BOOKING_STATUSES.map((value) => <option key={value} value={value}>{value}</option>)}
        </select></div>
    </div>
    {list.loading && <Skeleton label="Loading reservations" />}
    {list.error && <Alert tone="error">{list.error} <Button variant="quiet" onClick={list.refresh}>Try again</Button></Alert>}
    {list.value?.data.length === 0 && <PageState title="No reservations" description={status ? "None with this status." : "Reservations appear here once guests book."} />}
    {list.value && list.value.data.length > 0 && <div className="admin-table-scroll"><table className="admin-table">
      <caption>{plural(list.value.meta.total, "reservation")}</caption>
      <thead><tr><th scope="col">Guest</th><th scope="col">Stay</th><th scope="col">Rooms</th><th scope="col">Total</th><th scope="col">Status</th></tr></thead>
      <tbody>{list.value.data.map((booking) => <tr key={booking.id}>
        <th scope="row">{booking.guestName}<span className="muted">{booking.reference ?? "No reference yet"}</span></th>
        <td>{stayLabel(booking.checkIn, booking.checkOut)}<span className="muted">{plural(booking.nights, "night")}</span></td>
        <td>{booking.rooms.map((room) => room.name).join(", ")}<span className="muted">{partyLabel(booking.guests)}</span></td>
        <td>{money(booking.totalMinor, booking.currency)}</td>
        <td><BookingStatus status={booking.status} /></td>
      </tr>)}</tbody>
    </table></div>}
    {list.value && <Pagination meta={list.value.meta} onPageChange={setPage} />}
  </div>;
}
