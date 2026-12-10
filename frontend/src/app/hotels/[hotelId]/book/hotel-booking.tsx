"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { HoldTimer } from "@/components/hotels/hold-timer";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { checkoutPath } from "@/lib/checkout/navigation";
import { useResource } from "@/lib/itineraries/use-resource";
import { asHotel, isDate, isId, money, nightsBetween, plural, stayLabel, stayQuery, type AvailableRoom, type HotelBooking } from "@/lib/hotels/contracts";
import { HouseRules } from "../hotel-detail";
import styles from "../../hotels.module.css";

interface Party { adults: number; childrenAges: (number | null)[] }

export function HotelBookingForm({ hotelId }: { hotelId: string }) {
  const params = useSearchParams();
  const checkIn = params.get("checkIn"), checkOut = params.get("checkOut");
  const roomIds = [...new Set((params.get("roomIds") ?? "").split(",").filter(isId))].slice(0, 10);
  const valid = isDate(checkIn) && isDate(checkOut) && checkOut > checkIn && roomIds.length > 0;
  // Re-read availability: the selection page may be minutes old.
  const hotel = useResource(valid ? `/hotels/${hotelId}?${new URLSearchParams({ checkIn: checkIn!, checkOut: checkOut! })}` : null, asHotel, "public");
  const [booking, setBooking] = useState<HotelBooking>();
  const backToHotel = `/hotels/${hotelId}?${stayQuery(params)}`;

  if (!valid) return <PageState title="Choose your rooms first" description="Pick your dates and rooms on the hotel page." action={<LinkButton href={backToHotel}>Back to the hotel</LinkButton>} />;
  if (hotel.loading) return <Skeleton label="Checking your rooms are still free" />;
  if (hotel.error || !hotel.value) return <PageState title="We couldn’t check these rooms" description={hotel.error}
    action={<><Button onClick={hotel.refresh}>Try again</Button><LinkButton variant="secondary" href={backToHotel}>Back to the hotel</LinkButton></>} />;
  if (booking) return <HoldCreated booking={booking} />;

  const free = hotel.value.availableRooms ?? [];
  const rooms = roomIds.map((id) => free.find((room) => room.id === id)).filter((room): room is AvailableRoom => !!room);
  const gone = roomIds.length - rooms.length;
  if (rooms.length === 0) return <PageState title="Those rooms were just taken" description="None of the rooms you picked is free for these dates any more. Nothing was held."
    action={<LinkButton href={backToHotel}>Choose other rooms</LinkButton>} />;

  return <>
    <nav aria-label="Breadcrumb"><Link className="text-link" href={backToHotel}>← Back to {hotel.value.name}</Link></nav>
    <header className={styles.hotelHead}><p className="eyebrow">Step 2 of 3 · Guests</p><h1>Who’s <em className={styles.serif} style={{ color: "var(--brand)" }}>staying?</em></h1></header>
    {gone > 0 && <Alert tone="error" title="Your selection changed">{plural(gone, "room")} you picked is no longer free and was removed. Check the rest before you continue.</Alert>}
    <Allocation key={rooms.map((room) => room.id).join()} hotelId={hotelId} hotelName={hotel.value.name} rooms={rooms} checkIn={checkIn!} checkOut={checkOut!}
      guests={Number(params.get("guests") ?? rooms.length)} policies={hotel.value} backToHotel={backToHotel} onHeld={setBooking} />
  </>;
}

function startingParty(rooms: AvailableRoom[], guests: number): Party[] {
  // Spread the searched party over the rooms; at least one adult in each.
  let left = Math.max(guests, rooms.length);
  return rooms.map((room, index) => {
    const share = Math.min(room.maxOccupancy, Math.max(1, left - (rooms.length - index - 1)));
    left -= share;
    return { adults: share, childrenAges: [] };
  });
}

function Allocation({ hotelId, hotelName, rooms, checkIn, checkOut, guests, policies, backToHotel, onHeld }: {
  hotelId: string; hotelName: string; rooms: AvailableRoom[]; checkIn: string; checkOut: string; guests: number;
  policies: Parameters<typeof HouseRules>[0]["hotel"]; backToHotel: string; onHeld: (booking: HotelBooking) => void;
}) {
  const [party, setParty] = useState<Party[]>(() => startingParty(rooms, guests));
  const [errors, setErrors] = useState<string[]>([]);
  const [failure, setFailure] = useState<{ message: string; conflict: boolean }>();
  const [pending, setPending] = useState(false);
  const nights = nightsBetween(checkIn, checkOut);
  const total = rooms.reduce((sum, room) => sum + room.totalMinor, 0);

  const update = (index: number, change: Partial<Party>) => setParty((current) => current.map((entry, i) => i === index ? { ...entry, ...change } : entry));

  function check(): string[] {
    const problems = rooms.flatMap((room, index) => {
      const count = party[index].adults + party[index].childrenAges.length;
      if (count === 0) return [`${room.name}: add at least one guest.`];
      if (count > room.maxOccupancy) return [`${room.name}: sleeps at most ${room.maxOccupancy}.`];
      if (party[index].childrenAges.some((age) => age === null)) return [`${room.name}: choose each child’s age.`];
      return [];
    });
    if (!party.some((entry) => entry.adults > 0)) problems.push("The reservation needs at least one adult.");
    return problems;
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending) return;
    const problems = check();
    setErrors(problems); setFailure(undefined);
    if (problems.length) return;
    setPending(true);
    try {
      const booking = await api.request<HotelBooking>("/hotel-bookings", { method: "POST", json: {
        hotelId, checkIn, checkOut,
        rooms: rooms.map((room, index) => ({ roomId: room.id, adults: party[index].adults, childrenAges: party[index].childrenAges })),
      } });
      onHeld(booking);
    } catch (error) {
      setFailure({ message: errorMessage(error), conflict: error instanceof ApiError && error.status === 409 });
    } finally { setPending(false); }
  }

  return <form className={styles.bookGrid} onSubmit={submit} noValidate>
    <div className="form-stack">
      {rooms.map((room, index) => <fieldset key={room.id} className={styles.roomFields}>
        <legend>{room.name} · {room.type} <small className="muted">(sleeps {room.maxOccupancy})</small></legend>
        <div className={styles.inline}>
          <div className="field"><label htmlFor={`adults-${room.id}`}>Adults</label>
            <select id={`adults-${room.id}`} value={party[index].adults} onChange={(event) => update(index, { adults: Number(event.target.value) })}>
              {Array.from({ length: room.maxOccupancy + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
            </select></div>
          <div><Button type="button" variant="secondary" disabled={party[index].adults + party[index].childrenAges.length >= room.maxOccupancy}
            onClick={() => update(index, { childrenAges: [...party[index].childrenAges, null] })}>Add a child</Button></div>
        </div>
        {party[index].childrenAges.length > 0 && <div className={styles.children}>{party[index].childrenAges.map((age, child) => <div key={child} className="field">
          <label htmlFor={`child-${room.id}-${child}`}>Child {child + 1} age</label>
          <select id={`child-${room.id}-${child}`} value={age ?? ""} onChange={(event) => update(index, { childrenAges: party[index].childrenAges.map((value, i) => i === child ? Number(event.target.value) : value) })}>
            <option value="" disabled>Age</option>
            {Array.from({ length: 18 }, (_, n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <Button type="button" variant="quiet" aria-label={`Remove child ${child + 1} from ${room.name}`}
            onClick={() => update(index, { childrenAges: party[index].childrenAges.filter((_, i) => i !== child) })}>Remove</Button>
        </div>)}</div>}
      </fieldset>)}
      {errors.length > 0 && <Alert tone="error" title="Check the guests"><ul>{errors.map((error) => <li key={error}>{error}</li>)}</ul></Alert>}
      {failure && <Alert tone="error" title={failure.conflict ? "A room was just taken" : "We couldn’t hold these rooms"}>
        <p>{failure.message}</p>
        {failure.conflict && <p>Nothing was held: rooms are held all together or not at all. <Link className="text-link" href={backToHotel}>Choose rooms again ↗</Link></p>}
      </Alert>}
    </div>
    <aside className={styles.panel} aria-labelledby="summary-title">
      <h2 id="summary-title">{hotelName}</h2>
      <dl className={styles.facts}>
        <div><dt>Dates</dt><dd>{stayLabel(checkIn, checkOut)}</dd></div>
        <div><dt>Length</dt><dd>{plural(nights, "night")}</dd></div>
        {rooms.map((room, index) => <div key={room.id}><dt>{room.name} ({party[index].adults + party[index].childrenAges.length} guests)</dt><dd>{money(room.totalMinor, room.currency)}</dd></div>)}
      </dl>
      <p className={styles.total}>{money(total, rooms[0].currency)}</p>
      <small className="muted">Total for the whole stay. The server recalculates it when it holds your rooms.</small>
      <HouseRules hotel={policies} />
      <Button type="submit" pending={pending}>Hold rooms for 10 minutes</Button>
      <small className="muted">You pay on the next page. Your reservation is confirmed only after the payment is verified.</small>
    </aside>
  </form>;
}

function HoldCreated({ booking }: { booking: HotelBooking }) {
  return <section className={styles.panel} aria-labelledby="hold-title" style={{ maxWidth: 680 }}>
    <p className="eyebrow">Step 3 of 3 · Payment</p>
    <h1 id="hold-title" style={{ fontSize: "2.4rem" }}>Your rooms are held.</h1>
    <div className={styles.hold}>
      <strong>{money(booking.totalMinor, booking.currency)}</strong>
      <span>{booking.hotel.name} · {stayLabel(booking.checkIn, booking.checkOut)} · {plural(booking.rooms.length, "room")}</span>
      {booking.holdExpiresAt && <HoldTimer expiresAt={booking.holdExpiresAt} />}
    </div>
    <p className="muted">Status: {booking.status}. If you don’t pay in time, the hold expires and the rooms are released.</p>
    <div className="actions">
      {isId(booking.id) && <LinkButton href={checkoutPath("hotel", booking.id, `/my/hotel-bookings/${booking.id}`)}>Continue to secure checkout ↗</LinkButton>}
      <LinkButton variant="secondary" href={`/my/hotel-bookings/${booking.id}`}>View reservation</LinkButton>
    </div>
  </section>;
}
