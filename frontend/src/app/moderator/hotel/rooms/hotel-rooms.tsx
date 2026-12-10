"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { AssignedHotel, ModeratorHeading } from "@/components/hotels/assigned-hotel";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { addDays, asRoomNights, asRooms, dateLabel, isDate, money, todayIso, type Hotel, type ManagedRoom } from "@/lib/hotels/contracts";
import styles from "../../../hotels/hotels.module.css";

type Range = { from: string; to: string };

export function HotelRooms() {
  return <AssignedHotel>{(hotel) => <div className="admin-page">
    <ModeratorHeading title="Rooms & calendar" hotel={hotel}>Rooms are bookable only inside their date ranges and outside blocked dates.</ModeratorHeading>
    <Rooms hotel={hotel} />
    <Calendar hotel={hotel} />
  </div>}</AssignedHotel>;
}

function Rooms({ hotel }: { hotel: Hotel }) {
  const [page, setPage] = useState(1);
  const rooms = useResource(`/hotels/${hotel.id}/rooms?page=${page}`, asRooms);
  // Keep the cards on screen while a change reloads the list, so their success/error messages stay visible.
  const [shown, setShown] = useState<typeof rooms.value>(null);
  if (rooms.value && rooms.value !== shown) setShown(rooms.value);
  const list = rooms.value ?? (rooms.error ? null : shown);
  return <section className={styles.panel} aria-labelledby="rooms-title">
    <h2 id="rooms-title">Rooms</h2>
    <NewRoom hotelId={hotel.id} onCreated={rooms.refresh} />
    {rooms.loading && !list && <Skeleton label="Loading rooms" />}
    {rooms.error && <Alert tone="error">{rooms.error} <Button variant="quiet" onClick={rooms.refresh}>Try again</Button></Alert>}
    {list?.data.length === 0 && <PageState title="No rooms yet" description="Add your first room above, then give it bookable dates." />}
    {list?.data.map((room) => <RoomCard key={room.id} hotelId={hotel.id} room={room} onChanged={rooms.refresh} />)}
    {list && <Pagination meta={list.meta} pending={rooms.loading} onPageChange={setPage} />}
  </section>;
}

/** Shared room fields; price is entered in dollars and sent in cents (PAY-04). */
function readRoom(data: FormData) {
  const text = (key: string) => String(data.get(key) ?? "").trim();
  const room = { name: text("name"), type: text("type"), beds: Number(text("beds")), maxOccupancy: Number(text("maxOccupancy")), pricePerNightMinor: Math.round(Number(text("price")) * 100) };
  const errors: Record<string, string> = {};
  if (!room.name || room.name.length > 50) errors.name = "Enter a room number or name (up to 50 characters).";
  if (!room.type || room.type.length > 50) errors.type = "Enter a room type, for example Double.";
  if (!Number.isInteger(room.beds) || room.beds < 1 || room.beds > 20) errors.beds = "1 to 20 beds.";
  if (!Number.isInteger(room.maxOccupancy) || room.maxOccupancy < 1 || room.maxOccupancy > 20) errors.maxOccupancy = "Sleeps 1 to 20.";
  if (!(room.pricePerNightMinor >= 1 && room.pricePerNightMinor <= 10_000_000)) errors.price = "Enter a price above 0.";
  return { room, errors };
}

function RoomFields({ room, errors }: { room?: ManagedRoom; errors: Record<string, string> }) {
  return <div className={styles.inline}>
    <FormField name="name" label="Room number / name" required maxLength={50} defaultValue={room?.name} error={errors.name} />
    <FormField name="type" label="Type" required maxLength={50} defaultValue={room?.type} placeholder="Double" error={errors.type} />
    <FormField name="beds" label="Beds" type="number" min={1} max={20} required defaultValue={room?.beds ?? 1} error={errors.beds} />
    <FormField name="maxOccupancy" label="Sleeps up to" type="number" min={1} max={20} required defaultValue={room?.maxOccupancy ?? 2} error={errors.maxOccupancy} />
    <FormField name="price" label="Price per night (USD)" type="number" min={0.01} step="0.01" required defaultValue={room ? room.pricePerNightMinor / 100 : ""} error={errors.price} />
  </div>;
}

function NewRoom({ hotelId, onCreated }: { hotelId: string; onCreated: () => void }) {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const { room, errors: problems } = readRoom(new FormData(form));
    setErrors(problems); setFailure(""); setNotice("");
    if (Object.keys(problems).length) return;
    setPending(true);
    try { await api.request(`/hotels/${hotelId}/rooms`, { method: "POST", json: room }); form.reset(); setNotice(`Room ${room.name} added. Give it bookable dates below.`); onCreated(); }
    catch (error) { setFailure(errorMessage(error)); } // e.g. 409 duplicate room name
    finally { setPending(false); }
  }
  return <details className="itinerary-panel">
    <summary>Add a room</summary>
    <form className="form-stack" onSubmit={submit} noValidate aria-label="Add a room">
      <RoomFields errors={errors} />
      {failure && <Alert tone="error">{failure}</Alert>}
      {notice && <Alert tone="success">{notice}</Alert>}
      <div><Button type="submit" pending={pending}>Add room</Button></div>
    </form>
  </details>;
}

function RoomCard({ hotelId, room, onChanged }: { hotelId: string; room: ManagedRoom; onChanged: () => void }) {
  const base = `/hotels/${hotelId}/rooms/${room.id}`;
  const [editing, setEditing] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirm, setConfirm] = useState<"delete" | "deactivate">();

  async function run(work: () => Promise<unknown>, success: string) {
    setPending(true); setError(""); setNotice("");
    try { await work(); setNotice(success); setConfirm(undefined); onChanged(); return true; }
    catch (failure) { setError(errorMessage(failure)); return false; } // 409s explain reservation conflicts
    finally { setPending(false); }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const { room: changes, errors: problems } = readRoom(new FormData(event.currentTarget));
    setErrors(problems);
    if (Object.keys(problems).length) return;
    if (await run(() => api.request(base, { method: "PATCH", json: changes }), "Room saved. Existing reservations keep their booked price.")) setEditing(false);
  }

  const setRanges = (field: "availability" | "blocked", ranges: Range[], message: string) =>
    run(() => api.request(`${base}/availability`, { method: "PATCH", json: { [field]: ranges } }), message);

  return <article className={styles.roomCard} aria-labelledby={`room-${room.id}`}>
    <div className="actions" style={{ justifyContent: "space-between" }}>
      <div>
        <h3 id={`room-${room.id}`}>{room.name} · {room.type}</h3>
        <p className="muted">{room.beds} bed{room.beds > 1 ? "s" : ""} · sleeps {room.maxOccupancy} · {money(room.pricePerNightMinor, room.currency)} / night</p>
      </div>
      <span className={styles.status} data-status={room.active ? "Confirmed" : "Cancelled"}>{room.active ? "Active" : "Inactive"}</span>
    </div>
    {editing ? <form className="form-stack" onSubmit={save} noValidate aria-label={`Edit room ${room.name}`}>
      <RoomFields room={room} errors={errors} />
      <div className="actions"><Button type="submit" pending={pending}>Save room</Button><Button type="button" variant="quiet" onClick={() => setEditing(false)}>Cancel</Button></div>
    </form> : <div className="actions" style={{ gap: 8 }}>
      <Button variant="secondary" onClick={() => setEditing(true)}>Edit details</Button>
      {room.active ? <Button variant="quiet" onClick={() => setConfirm("deactivate")}>Deactivate</Button>
        : <Button variant="quiet" pending={pending} onClick={() => void run(() => api.request(base, { method: "PATCH", json: { active: true } }), "Room reactivated.")}>Reactivate</Button>}
      <Button variant="quiet" onClick={() => setConfirm("delete")}>Delete</Button>
    </div>}

    <RangeList title="Bookable dates" kind="availability" ranges={room.availability} pending={pending}
      onAdd={(range) => run(() => api.request(`${base}/availability`, { method: "POST", json: range }), "Bookable dates added.")}
      onRemove={(range) => setRanges("availability", room.availability.filter((item) => item !== range), "Bookable dates removed.")} />
    <RangeList title="Blocked dates" kind="blocked" ranges={room.blocked} pending={pending}
      onAdd={(range) => setRanges("blocked", [...room.blocked, range], "Dates blocked.")}
      onRemove={(range) => setRanges("blocked", room.blocked.filter((item) => item !== range), "Block removed.")} />

    {error && !confirm && <Alert tone="error" title="Not changed">{error}</Alert>}
    {notice && <Alert tone="success">{notice}</Alert>}
    <ConfirmDialog open={!!confirm} title={confirm === "delete" ? `Delete room ${room.name}?` : `Deactivate room ${room.name}?`}
      confirmLabel={confirm === "delete" ? "Delete room" : "Deactivate"} pending={pending}
      onCancel={() => { setConfirm(undefined); setError(""); }}
      onConfirm={() => void (confirm === "delete"
        ? run(() => api.request(base, { method: "DELETE" }), "Room deleted.")
        : run(() => api.request(base, { method: "PATCH", json: { active: false } }), "Room deactivated. It no longer appears in search."))}>
      <p>{confirm === "delete" ? "Only rooms that were never reserved can be deleted. Otherwise, deactivate it." : "Rooms with upcoming reservations can’t be deactivated."}</p>
      {confirm && error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </article>;
}

function RangeList({ title, kind, ranges, pending, onAdd, onRemove }: {
  title: string; kind: "availability" | "blocked"; ranges: Range[]; pending: boolean;
  onAdd: (range: Range) => Promise<boolean>; onRemove: (range: Range) => void;
}) {
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const range = { from: String(data.get("from")), to: String(data.get("to")) };
    if (!isDate(range.from) || !isDate(range.to)) return setError("Choose both dates.");
    if (range.to <= range.from) return setError("The end must be after the first night.");
    setError("");
    if (await onAdd(range)) form.reset();
  }
  const label = kind === "availability" ? "bookable" : "blocked";
  return <div className="form-stack" style={{ gap: 10 }}>
    <strong style={{ fontSize: ".85rem" }}>{title}</strong>
    {ranges.length ? <ul className={styles.ranges}>{[...ranges].sort((a, b) => a.from.localeCompare(b.from)).map((range) => <li key={`${range.from}-${range.to}`} data-kind={kind}>
      {dateLabel(range.from)} → {dateLabel(range.to)}
      <Button type="button" variant="quiet" disabled={pending} onClick={() => onRemove(range)} aria-label={`Remove ${label} ${range.from} to ${range.to}`}>×</Button>
    </li>)}</ul> : <p className="muted" style={{ fontSize: ".85rem" }}>{kind === "availability" ? "None yet: this room can’t be booked." : "No blocked dates."}</p>}
    <form className={styles.inline} onSubmit={submit} noValidate aria-label={`Add ${label} dates`}>
      <FormField name="from" label="First night" type="date" min={todayIso()} />
      <FormField name="to" label="Day after the last night" type="date" min={todayIso()} />
      <div><Button type="submit" variant="secondary" disabled={pending}>{kind === "availability" ? "Add dates" : "Block dates"}</Button></div>
    </form>
    {error && <small className="field-error" role="alert">{error}</small>}
  </div>;
}

/** HTL-08: each room's status per night for up to 31 nights. */
function Calendar({ hotel }: { hotel: Hotel }) {
  const [from, setFrom] = useState(todayIso());
  const [nights, setNights] = useState(14);
  const [page, setPage] = useState(1);
  const valid = isDate(from);
  const view = useResource(valid ? `/hotels/${hotel.id}/availability?from=${from}&to=${addDays(from, nights)}&page=${page}` : null, asRoomNights);
  const dates = Array.from({ length: nights }, (_, index) => addDays(from, index));
  const symbol = { Available: "✓", Blocked: "×", Unavailable: "–", Booked: "" };
  return <section className={styles.panel} aria-labelledby="calendar-title">
    <h2 id="calendar-title">Occupancy calendar</h2>
    <div className={styles.inline}>
      <FormField label="Starting night" type="date" value={from} onChange={(event) => { setFrom(event.target.value); setPage(1); }} />
      <div className="field"><label htmlFor="calendar-nights">Show</label>
        <select id="calendar-nights" value={nights} onChange={(event) => { setNights(Number(event.target.value)); setPage(1); }}>
          <option value={7}>7 nights</option><option value={14}>14 nights</option><option value={31}>31 nights</option>
        </select></div>
    </div>
    <p className={styles.legend}><span>✓ Available</span><span>× Blocked</span><span>– Not bookable</span><span>Dark = booked (reference shown)</span></p>
    {view.loading && <Skeleton label="Loading calendar" />}
    {view.error && <Alert tone="error">{view.error}</Alert>}
    {view.value && view.value.data.length === 0 && <p className="muted">No rooms to show.</p>}
    {view.value && view.value.data.length > 0 && <div className={styles.calendarScroll}><table className={styles.calendar}>
      <caption className="muted" style={{ textAlign: "left", padding: 8 }}>Nights from {dateLabel(from)}</caption>
      <thead><tr><th scope="col">Room</th>{dates.map((date) => <th key={date} scope="col">{date.slice(8)}<br />{new Date(`${date}T00:00:00Z`).toLocaleString("en", { month: "short", timeZone: "UTC" })}</th>)}</tr></thead>
      <tbody>{view.value.data.map((room) => <tr key={room.roomId}>
        <th scope="row">{room.name}{!room.active && " (inactive)"}</th>
        {room.nights.map((night) => <td key={night.date} data-status={night.status} title={`${room.name}, ${night.date}: ${night.status}${night.reference ? ` (${night.reference})` : ""}`}>
          {night.status === "Booked" ? night.reference ?? "Hold" : symbol[night.status]}
        </td>)}
      </tr>)}</tbody>
    </table></div>}
    {view.value && <Pagination meta={view.value.meta} onPageChange={setPage} />}
  </section>;
}
