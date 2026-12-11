"use client";

import { useEffect, useState } from "react";
import { Button, LinkButton } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import { errorMessage } from "@/lib/api/errors";
import { fare } from "../../../flights/flight-summary";
import styles from "../../../flights/flights.module.css";
import type { AssignedFlight } from "../airline-contracts";
import { FlightEditor } from "./flight-editor";
import { CabinEditor } from "./cabin-editor";

const utcTime = new Intl.DateTimeFormat("en", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" });

export function FlightSchedule() {
  const [page, setPage] = useState(1);
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ key: string; result?: PageResult<AssignedFlight>; error?: string }>();
  const [editor, setEditor] = useState<"new" | { mode: "schedule" | "cabin"; flight: AssignedFlight }>();
  const [notice, setNotice] = useState("");
  const key = `${page}-${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    api.request<PageResult<AssignedFlight>>(`/flights/assigned?page=${page}`, { signal: controller.signal }).then(
      (result) => { if (!controller.signal.aborted) setResponse({ key, result }); },
      (failure) => { if (!controller.signal.aborted) setResponse({ key, error: errorMessage(failure) }); },
    );
    return () => controller.abort();
  }, [page, key]);

  const current = response?.key === key ? response : undefined;
  const result = current?.result;
  function onSave(message: string) {
    if (editor === "new") setPage(1);
    setEditor(undefined);
    setNotice(message);
    retry((count) => count + 1);
  }

  return <div className={styles.results}>
    {notice && <Alert tone="success">{notice}</Alert>}
    {result && !editor && <div><Button onClick={() => { setNotice(""); setEditor("new"); }}>New flight</Button></div>}
    {editor && (editor !== "new" && editor.mode === "cabin"
      ? <CabinEditor flight={editor.flight} onClose={() => setEditor(undefined)} onSave={onSave} />
      : <FlightEditor flight={editor === "new" ? undefined : editor.flight} onClose={() => setEditor(undefined)} onSave={onSave} />)}
    {!current && <Skeleton label="Loading assigned flight schedule" />}
    {current?.error && <PageState title="Flight schedule unavailable" description={current.error}
      action={<Button onClick={() => retry((count) => count + 1)}>Try again</Button>} />}
    {result && !result.data.length && <PageState title="No flights on this page"
      description={page === 1 ? "Your airline has no flights in its schedule." : undefined}
      action={page > 1 ? <Button variant="secondary" disabled={!!editor} onClick={() => setPage(1)}>Back to first page</Button> : undefined} />}
    {result?.data.map((flight) => <article className={styles.result} key={flight.id}>
      <header>
        <h2>{flight.flightNumber} · {flight.departureAirportId} to {flight.arrivalAirportId}</h2>
        <p className="muted">{flight.status} · Local departure date {flight.departureLocalDate}</p>
      </header>
      <div className={styles.route}>
        <p>Departs <time dateTime={flight.departureAt}>{utcTime.format(new Date(flight.departureAt))} UTC</time></p>
        <p>Arrives <time dateTime={flight.arrivalAt}>{utcTime.format(new Date(flight.arrivalAt))} UTC</time></p>
      </div>
      <ul className={styles.cabins}>{flight.cabins.map((cabin) => <li key={cabin.category}>
        <strong>{cabin.category}</strong>
        <span>{fare(cabin.price, "USD")} per seat</span>
        <small>{cabin.totalSeats} capacity · {cabin.bookedSeats} booked · {cabin.heldSeats} held</small>
      </li>)}</ul>
      <div className="actions">
        {!editor && <LinkButton variant="secondary" href={`/moderator/airline/flights/${encodeURIComponent(flight.id)}`}>View roster</LinkButton>}
        {flight.status === "Scheduled" && <>
          <Button variant="secondary" disabled={!!editor}
            onClick={() => { setNotice(""); setEditor({ mode: "schedule", flight }); }}>Edit schedule</Button>
          <Button variant="secondary" disabled={!!editor}
            onClick={() => { setNotice(""); setEditor({ mode: "cabin", flight }); }}>Manage cabins</Button>
        </>}
      </div>
    </article>)}
    {result && <Pagination meta={result.meta} pending={!!editor} onPageChange={setPage} />}
  </div>;
}
