"use client";

import Link from "next/link";
import { AssignedHotel } from "@/components/hotels/assigned-hotel";
import { RatingLine, Stars } from "@/components/hotels/hotel-ui";
import { useResource } from "@/lib/itineraries/use-resource";
import { asBookings, asRooms, type Hotel } from "@/lib/hotels/contracts";
import { usePlaces } from "@/lib/hotels/places";
import styles from "../../hotels/hotels.module.css";

export function HotelOverview() {
  return <AssignedHotel>{(hotel) => <Summary hotel={hotel} />}</AssignedHotel>;
}

function Summary({ hotel }: { hotel: Hotel }) {
  const { place } = usePlaces();
  const rooms = useResource(`/hotels/${hotel.id}/rooms?page=1`, asRooms);
  const confirmed = useResource(`/hotels/${hotel.id}/reservations?status=Confirmed`, asBookings);
  const pending = useResource(`/hotels/${hotel.id}/reservations?status=Pending%20Payment`, asBookings);
  const count = (value: { meta: { total: number } } | null) => value ? String(value.meta.total) : "…";
  return <section className={styles.panel} aria-labelledby="hotel-summary" style={{ marginTop: 28 }}>
    <p className="eyebrow">Your hotel</p>
    <h2 id="hotel-summary" style={{ fontSize: "2rem" }}>{hotel.name}</h2>
    <p className="muted">{hotel.address} · {place(hotel.cityId, hotel.countryCode)}</p>
    <p className="actions"><Stars count={hotel.starRating} /><RatingLine average={hotel.averageRating} count={hotel.ratingCount} /><span className={styles.status} data-status={hotel.active ? "Confirmed" : "Cancelled"}>{hotel.active ? "Active" : "Deactivated"}</span></p>
    <dl className={styles.rules}>
      <div><dt>Rooms</dt><dd>{count(rooms.value)}</dd></div>
      <div><dt>Confirmed reservations</dt><dd>{count(confirmed.value)}</dd></div>
      <div><dt>Waiting for payment</dt><dd>{count(pending.value)}</dd></div>
      <div><dt>Photos</dt><dd>{hotel.images.length} / 5</dd></div>
    </dl>
    <nav className="actions" aria-label="Hotel tasks">
      <Link className="text-link" href="/moderator/hotel/profile">Edit profile & policies ↗</Link>
      <Link className="text-link" href="/moderator/hotel/rooms">Rooms & calendar ↗</Link>
      <Link className="text-link" href="/moderator/hotel/reservations">Reservations ↗</Link>
      <Link className="text-link" href="/moderator/hotel/reviews">Reply to reviews ↗</Link>
    </nav>
  </section>;
}
