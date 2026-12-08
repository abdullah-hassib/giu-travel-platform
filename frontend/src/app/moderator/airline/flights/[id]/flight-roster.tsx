"use client";

import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { saveDownload } from "@/lib/api/save-download";
import styles from "../../../../flights/flights.module.css";
import type { FlightCancellation, FlightRoster } from "../../airline-contracts";

const utcTime = new Intl.DateTimeFormat("en", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });

export function FlightRosterPageContent({ id }: { id: string }) {
  const validId = /^[a-f\d]{24}$/i.test(id);
  const path = `/flights/${id}`;
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ key: string; roster?: FlightRoster; error?: string; unavailable?: boolean }>();
  const [confirmation, setConfirmation] = useState(false);
  const [pending, setPending] = useState<"export" | "cancel">();
  const [feedback, setFeedback] = useState<{ tone: "success" | "error"; message: string }>();
  const key = `${page}-${attempt}`;

  useEffect(() => {
    if (!validId) return;
    const controller = new AbortController();
    api.request<FlightRoster>(`${path}/bookings?page=${page}`, { signal: controller.signal }).then(
      (roster) => { if (!controller.signal.aborted) setResponse({ key, roster }); },
      (error) => {
        if (!controller.signal.aborted) setResponse({
          key, error: errorMessage(error),
          unavailable: error instanceof ApiError && [400, 403, 404].includes(error.status),
        });
      },
    );
    return () => controller.abort();
  }, [validId, path, page, key]);

  const current = response?.key === key ? response : undefined;
  const roster = current?.roster;
  const flight = roster?.flight;
  const unavailable = !validId || current?.unavailable;

  async function exportCsv() {
    if (!flight || pending) return;
    setPending("export");
    setFeedback(undefined);
    try {
      saveDownload(await api.downloadCsv(`${path}/passengers/export`), `flight-${id}-passengers.csv`);
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setPending(undefined);
    }
  }

  async function cancelFlight() {
    if (!confirmation || pending || flight?.status !== "Scheduled") return;
    setPending("cancel");
    setFeedback(undefined);
    try {
      const result = await api.request<FlightCancellation>(`${path}/cancel`, { method: "POST", json: { confirmed: true } });
      const bookings = result.cancelledBookings;
      const holds = result.expiredHolds;
      setFeedback({
        tone: "success",
        message: `Flight ${result.flight.flightNumber} cancelled. Full refunds requested for ${bookings} ${bookings === 1 ? "booking" : "bookings"}. ${holds} pending ${holds === 1 ? "hold expired" : "holds expired"}.`,
      });
      setPage(1);
    } catch (error) {
      setFeedback({ tone: "error", message: errorMessage(error) });
    } finally {
      setConfirmation(false);
      setPending(undefined);
      retry((count) => count + 1);
    }
  }

  return <>
    <div className={styles.heading}><LinkButton href="/moderator/airline/flights" variant="secondary">Back to flight schedule</LinkButton></div>
    {feedback && <Alert tone={feedback.tone}>{feedback.message}</Alert>}
    {!current && !unavailable && <Skeleton label="Loading flight roster" />}
    {unavailable && <PageState title="Flight roster unavailable" description="Open a flight from your airline’s schedule." />}
    {current?.error && !unavailable && <PageState title="Flight roster could not be loaded" description={current.error}
      action={<Button onClick={() => retry((count) => count + 1)}>Try again</Button>} />}
    {roster && flight && <div className={styles.results}>
      <section className={styles.panel}>
        <header>
          <h1>{flight.flightNumber} roster</h1>
          <p className="muted">{flight.status}</p>
        </header>
        <div className={styles.route}>
          <p>Departs <time dateTime={flight.departureAt}>{utcTime.format(new Date(flight.departureAt))} UTC</time></p>
          <p>Arrives <time dateTime={flight.arrivalAt}>{utcTime.format(new Date(flight.arrivalAt))} UTC</time></p>
        </div>
        <h2>Cabin inventory</h2>
        <ul className={styles.cabins}>{flight.cabins.map((cabin) => <li key={cabin.category}>
          <strong>{cabin.category}</strong>
          <span>{cabin.availableSeats} available · {cabin.totalSeats} capacity</span>
          <small>{cabin.bookedSeats} booked · {cabin.heldSeats} held</small>
        </li>)}</ul>
        <div className="actions">
          <Button variant="secondary" pending={pending === "export"} disabled={!!pending} onClick={() => void exportCsv()}>Export passenger CSV</Button>
          {flight.status === "Scheduled" && <Button variant="danger" disabled={!!pending}
            onClick={() => { setFeedback(undefined); setConfirmation(true); }}>Cancel flight</Button>}
        </div>
      </section>
      <section className={styles.panel}>
        <h2>Bookings and passengers</h2>
        {!roster.data.length && <PageState title={page > 1 ? "No bookings on this page" : "No confirmed or cancelled bookings"}
          action={page > 1 ? <Button variant="secondary" onClick={() => setPage(1)}>Back to first page</Button> : undefined} />}
        {roster.data.map((booking) => <article className={styles.result} key={booking.bookingId}>
          <header>
            <h3>{booking.reference}</h3>
            <p className="muted">{booking.status} · {booking.cabinCategory} · {booking.seatsReserved} {booking.seatsReserved === 1 ? "seat" : "seats"}</p>
          </header>
          <ul aria-label="Passenger names">{booking.passengerNames.map((name, index) => <li key={index}>{name}</li>)}</ul>
        </article>)}
        <Pagination meta={roster.meta} pending={!!pending} onPageChange={setPage} />
      </section>
      <ConfirmDialog open={confirmation} title={`Cancel flight ${flight.flightNumber}?`} confirmLabel="Confirm flight cancellation"
        pending={pending === "cancel"} onCancel={() => setConfirmation(false)} onConfirm={() => void cancelFlight()}>
        <p>This cancels the flight and all affected confirmed bookings, including both legs of round trips. The system will notify travelers, request full refunds, and expire pending seat holds.</p>
      </ConfirmDialog>
    </div>}
  </>;
}
