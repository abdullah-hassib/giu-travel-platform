"use client";
import { useState, type FormEvent } from "react";
import { BOOKING_STATUSES, calendarDate, listPath, parseBookings, usd } from "@/lib/admin/contracts";
import { useAdminList } from "@/lib/admin/use-admin-list";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Pagination } from "../ui/pagination";
import { Alert } from "../ui/status";
import { AdminHeading, ListState, SelectField, StatusBadge } from "./shared";

export function Bookings() {
  const [filters, setFilters] = useState({ type: "", status: "", from: "", to: "" });
  const [page, setPage] = useState(1);
  const [error, setError] = useState("");
  const list = useAdminList(listPath("bookings", page, filters), parseBookings);
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const next = { type: String(data.get("type") ?? ""), status: String(data.get("status") ?? ""), from: String(data.get("from") ?? ""), to: String(data.get("to") ?? "") };
    if ((next.from && !calendarDate(next.from)) || (next.to && !calendarDate(next.to)) || (next.from && next.to && next.from > next.to)) { setError("Use valid calendar dates with From on or before To."); return; }
    setError(""); setFilters(next); setPage(1);
  }
  return <><AdminHeading title="Booking oversight">Review flight and hotel bookings together. Administrators cannot change traveler bookings here.</AdminHeading>
    <form className="admin-filters" aria-label="Booking filters" onSubmit={filter} noValidate>
      <SelectField label="Booking type" name="type"><option value="">Flights and hotels</option><option value="flight">Flight</option><option value="hotel">Hotel</option></SelectField>
      <SelectField label="Booking status" name="status"><option value="">All statuses</option>{BOOKING_STATUSES.map((s) => <option key={s}>{s}</option>)}</SelectField>
      <FormField label="From start date" name="from" type="date" /><FormField label="To start date" name="to" type="date" />
      <Button type="submit">Apply filters</Button>
    </form>
    {error && <Alert tone="error">{error}</Alert>}
    <p className="muted">Date filters include the booking start date. Hotel checkout is exclusive; flight end dates use UTC arrival, while start dates use local departure.</p>
    <ListState loading={list.loading} error={list.error} empty={list.result?.data.length === 0} refresh={list.refresh} />
    {!!list.result?.data.length && <div className="admin-table-scroll" role="region" aria-label="Booking results" tabIndex={0}><table className="admin-table"><caption>Bookings — ten per page across both types</caption><thead><tr><th scope="col">Reference / type</th><th scope="col">Traveler</th><th scope="col">Provider</th><th scope="col">Dates</th><th scope="col">Amount</th><th scope="col">Status</th></tr></thead><tbody>{list.result.data.map((booking) => <tr key={`${booking.type}:${booking.id}`}>
      <th scope="row">{booking.reference ?? "Not assigned"}<span>{booking.type}</span><details><summary>Identifiers</summary><small>Booking: {booking.id}<br />Traveler: {booking.user.id}<br />Provider: {booking.provider.id}</small></details></th>
      <td>{booking.user.name}</td><td>{booking.provider.name}</td><td>{booking.dates.from}<span>to {booking.dates.to}</span></td><td>{usd(booking.amountMinor)} USD</td><td><StatusBadge value={booking.status} /></td>
    </tr>)}</tbody></table></div>}
    {list.result && <Pagination meta={list.result.meta} onPageChange={setPage} />}<Button variant="quiet" disabled={list.loading} onClick={list.refresh}>Refresh bookings</Button>
  </>;
}
