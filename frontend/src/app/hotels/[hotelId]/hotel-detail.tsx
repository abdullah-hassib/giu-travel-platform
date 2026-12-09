"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { RatingLine, Stars } from "@/components/hotels/hotel-ui";
import { ReportButton } from "@/components/community/report-button";
import { useResource } from "@/lib/itineraries/use-resource";
import { asHotel, asReviews, dateLabel, isDate, money, nightsBetween, plural, stayQuery, tierText, todayIso, type AvailableRoom, type Hotel } from "@/lib/hotels/contracts";
import { usePlaces } from "@/lib/hotels/places";
import styles from "../hotels.module.css";

export function HotelDetail({ hotelId }: { hotelId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  const checkIn = params.get("checkIn"), checkOut = params.get("checkOut");
  // Only a valid future stay is sent; otherwise the page shows the hotel without rooms.
  const stay = isDate(checkIn) && isDate(checkOut) && checkIn >= todayIso() && checkOut > checkIn ? { checkIn, checkOut } : null;
  const path = `/hotels/${hotelId}${stay ? `?${new URLSearchParams(stay)}` : ""}`;
  const hotel = useResource(path, asHotel, "public");
  const { city, country } = usePlaces();

  const backQuery = new URLSearchParams(params);
  const fromSearch = backQuery.has("countryCode") || backQuery.has("cityId");

  if (hotel.loading) return <Skeleton label="Loading hotel" />;
  if (hotel.error || !hotel.value) return <PageState title="This hotel isn’t available" description={hotel.error || "It may have been removed or deactivated."}
    action={<><Button variant="secondary" onClick={hotel.refresh}>Try again</Button><LinkButton href="/hotels">Search hotels</LinkButton></>} />;

  const data = hotel.value;
  return <>
    <nav aria-label="Breadcrumb"><Link className="text-link" href={fromSearch ? `/hotels?${backQuery}` : "/hotels"}>← {fromSearch ? "Back to results" : "All hotels"}</Link></nav>
    <header className={styles.hotelHead}>
      <p className="eyebrow">{city(data.cityId)} · {country(data.countryCode)}</p>
      <h1>{data.name}</h1>
      <div className={styles.headFacts}><Stars count={data.starRating} /><RatingLine average={data.averageRating} count={data.ratingCount} /><span>{data.address}</span></div>
    </header>
    {data.images.length > 0 && <div className={`${styles.gallery} ${data.images.length === 1 ? styles.single : ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {data.images.map((image, index) => <img key={image.id} src={image.url} alt={`${data.name} photo ${index + 1}`} />)}
    </div>}
    <div className={styles.detailGrid}>
      <div className={styles.main}>
        {data.description && <section className={styles.section} aria-labelledby="about"><h2 id="about">About the <em>hotel</em></h2><p className={styles.prose}>{data.description}</p></section>}
        {data.amenities.length > 0 && <section className={styles.section} aria-labelledby="amenities"><h2 id="amenities">Amenities</h2>
          <ul className={styles.amenities}>{data.amenities.map((amenity) => <li key={amenity}>{amenity}</li>)}</ul></section>}
        <section className={styles.section} aria-labelledby="rules"><h2 id="rules">House <em>rules</em></h2><HouseRules hotel={data} /></section>
        <HotelReviews hotelId={hotelId} />
      </div>
      <aside className={styles.aside} aria-labelledby="your-stay">
        <h2 id="your-stay">Your stay</h2>
        <StayForm key={params.toString()} params={params} onChange={(next) => router.replace(`/hotels/${hotelId}?${next}`, { scroll: false })} />
        {stay && data.availableRooms ? <RoomPicker key={path} hotelId={hotelId} rooms={data.availableRooms} nights={nightsBetween(stay.checkIn, stay.checkOut)} params={params} />
          : <p className="muted">Choose your dates to see which rooms are free for every night.</p>}
      </aside>
    </div>
  </>;
}

export function HouseRules({ hotel }: { hotel: Pick<Hotel, "checkInTime" | "checkOutTime" | "cancellationTiers"> }) {
  return <>
    <dl className={styles.rules}>
      <div><dt>Check-in from</dt><dd>{hotel.checkInTime}</dd></div>
      <div><dt>Check-out by</dt><dd>{hotel.checkOutTime}</dd></div>
    </dl>
    <h3 style={{ fontSize: "1rem", marginTop: 20 }}>If you cancel a confirmed stay</h3>
    {hotel.cancellationTiers.length ? <ul className={styles.tiers}>{hotel.cancellationTiers.map((tier) => <li key={tier.daysBefore}>{tierText(tier)}</li>)}
      <li>Later than that: no refund</li></ul>
      : <p className="muted">This hotel gives no refund when a stay is cancelled.</p>}
  </>;
}

function StayForm({ params, onChange }: { params: URLSearchParams; onChange: (query: URLSearchParams) => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const today = todayIso();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const checkIn = String(data.get("checkIn")), checkOut = String(data.get("checkOut")), guests = Number(data.get("guests"));
    const next: Record<string, string> = {};
    if (!isDate(checkIn)) next.checkIn = "Choose a check-in date.";
    else if (checkIn < today) next.checkIn = "Check-in cannot be in the past.";
    if (!isDate(checkOut)) next.checkOut = "Choose a check-out date.";
    else if (isDate(checkIn) && checkOut <= checkIn) next.checkOut = "Check-out must be after check-in.";
    if (!Number.isInteger(guests) || guests < 1 || guests > 100) next.guests = "Enter 1 to 100 guests.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const query = new URLSearchParams(params);
    query.set("checkIn", checkIn); query.set("checkOut", checkOut); query.set("guests", String(guests));
    onChange(query);
  }
  const pastDates = params.has("checkIn") && !(isDate(params.get("checkIn")) && params.get("checkIn")! >= today);
  return <form onSubmit={submit} noValidate className="form-stack" aria-label="Stay dates">
    {pastDates && <Alert tone="error">Those dates are no longer valid. Choose new ones.</Alert>}
    <div className={styles.dates}>
      <FormField name="checkIn" label="Check-in" type="date" min={today} defaultValue={params.get("checkIn") ?? ""} error={errors.checkIn} />
      <FormField name="checkOut" label="Check-out" type="date" min={today} defaultValue={params.get("checkOut") ?? ""} error={errors.checkOut} />
    </div>
    <FormField name="guests" label="Guests" type="number" min={1} max={100} defaultValue={params.get("guests") ?? "2"} error={errors.guests} />
    <Button type="submit" variant="secondary">Check free rooms</Button>
  </form>;
}

function RoomPicker({ hotelId, rooms, nights, params }: { hotelId: string; rooms: AvailableRoom[]; nights: number; params: URLSearchParams }) {
  const [selected, setSelected] = useState<string[]>([]);
  const guests = Number(params.get("guests") ?? 1);
  const chosen = rooms.filter((room) => selected.includes(room.id));
  const capacity = chosen.reduce((sum, room) => sum + room.maxOccupancy, 0);
  const total = chosen.reduce((sum, room) => sum + room.totalMinor, 0);
  if (rooms.length === 0) return <PageState title="Fully booked" description="No room is free for every night of these dates. Try other dates." />;
  const book = stayQuery(params);
  book.set("roomIds", selected.join(","));
  return <div className="form-stack">
    <p className="muted">{plural(rooms.length, "room")} free for all {plural(nights, "night")}. Pick one or more.</p>
    <ul className={styles.roomList}>{rooms.map((room) => <li key={room.id}>
      <label className={styles.roomOption}>
        <input type="checkbox" checked={selected.includes(room.id)}
          onChange={(event) => setSelected((current) => event.target.checked ? [...current, room.id] : current.filter((id) => id !== room.id))} />
        <span><strong>{room.name} · {room.type}</strong><small>{plural(room.beds, "bed")} · sleeps up to {room.maxOccupancy}</small></span>
        <span className={styles.roomPrice}><b>{money(room.totalMinor, room.currency)}</b>{money(room.pricePerNightMinor, room.currency)} / night</span>
      </label>
    </li>)}</ul>
    {chosen.length > 0 && <dl className={styles.facts} aria-live="polite">
      <div><dt>Selected</dt><dd>{plural(chosen.length, "room")}, sleeps up to {capacity}</dd></div>
      <div><dt>Stay total</dt><dd><strong>{money(total, chosen[0].currency)}</strong></dd></div>
    </dl>}
    {chosen.length > 0 && capacity < guests && <Alert>These rooms sleep {capacity}, fewer than your {plural(guests, "guest")}. Add a room or change the party on the next step.</Alert>}
    {chosen.length > 0 ? <LinkButton href={`/hotels/${hotelId}/book?${book}`}>Continue with {plural(chosen.length, "room")} ↗</LinkButton>
      : <Button disabled>Select a room to continue</Button>}
    <small className="muted">Nothing is held yet. Rooms are held for 10 minutes once you confirm the next step.</small>
  </div>;
}

function HotelReviews({ hotelId }: { hotelId: string }) {
  const [page, setPage] = useState(1);
  const reviews = useResource(`/hotels/${hotelId}/reviews?page=${page}`, asReviews, "public");
  return <section className={styles.section} aria-labelledby="reviews">
    <h2 id="reviews">Guest <em>reviews</em></h2>
    {reviews.loading && <Skeleton label="Loading reviews" />}
    {reviews.error && <Alert tone="error">{reviews.error} <Button variant="quiet" onClick={reviews.refresh}>Try again</Button></Alert>}
    {reviews.value && <>
      <div className={styles.reviewsHead}>
        <span className={styles.bigRating}>{reviews.value.averageRating === null ? "–" : reviews.value.averageRating.toFixed(1)}</span>
        <p className="muted">{reviews.value.ratingCount ? `Average of ${plural(reviews.value.ratingCount, "rating")} from completed stays.` : "No ratings yet. Reviews come from guests after a completed stay."}</p>
      </div>
      {reviews.value.data.length > 0 && <ol className={styles.reviewList}>{reviews.value.data.map((review) => <li key={review.id} className={styles.review}>
        <div className={styles.reviewMeta}><Stars count={review.rating} /><strong>{review.authorName}</strong><time dateTime={review.createdAt}>{dateLabel(review.createdAt)}</time><ReportButton targetType="review" targetId={review.id} what="review" /></div>
        {review.comment && <p>{review.comment}</p>}
        {review.reply && <div className={styles.reply}><small>Response from the hotel</small><p>{review.reply.comment}</p></div>}
      </li>)}</ol>}
      <Pagination meta={reviews.value.meta} onPageChange={setPage} />
    </>}
  </section>;
}
