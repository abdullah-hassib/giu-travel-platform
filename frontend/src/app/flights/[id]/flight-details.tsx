"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Alert, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { bookingUrl, type Flight } from "../flight-contracts";
import { fare, FlightSummary } from "../flight-summary";
import styles from "../flights.module.css";

export function FlightDetails({ id }: { id: string }) {
  const params = useSearchParams();
  const query = params.toString();
  const [response, setResponse] = useState<{ id: string; flight?: Flight; error?: string }>();
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.request<Flight>(`/flights/${encodeURIComponent(id)}`, { access: "public", signal: controller.signal })
      .then(
        (flight) => { if (!controller.signal.aborted) setResponse({ id, flight }); },
        (error) => { if (!controller.signal.aborted) setResponse({ id, error: errorMessage(error) }); },
      );
    return () => controller.abort();
  }, [id, attempt]);

  const current = response?.id === id ? response : undefined;
  const flight = current?.flight;
  return <>
    <div className={styles.heading}><LinkButton variant="secondary" href={query ? `/flights?${query}` : "/flights"}>Back to flight search</LinkButton></div>
    {!current && <Skeleton label="Loading flight details" />}
    {current?.error && <Alert tone="error" title="Flight details could not be loaded">
      <p>{current.error}</p>
      <Button variant="secondary" onClick={() => { setResponse(undefined); retry((count) => count + 1); }}>Try again</Button>
    </Alert>}
    {flight && <article className={styles.panel}>
      <header>
        <h1>{flight.airline.name} · {flight.flightNumber}</h1>
        <p className="muted">{flight.status}</p>
      </header>
      <FlightSummary flight={flight} />
      {flight.status === "Scheduled" && !params.has("returnDate") && <div className="actions">
        {flight.cabins.filter((cabin) => cabin.availableSeats > 0).map((cabin) =>
          <LinkButton key={cabin.category} href={bookingUrl(query, {
            flightId: flight.id, cabinCategory: cabin.category, departureAt: flight.departureAt, arrivalAt: flight.arrivalAt,
          })}>Book {cabin.category}</LinkButton>)}
      </div>}
      <section>
        <h2>Extra baggage</h2>
        {flight.extraBagPriceMinor === null || flight.maxExtraBags === null
          ? <p>Extra baggage policy is unavailable.</p>
          : <p>{fare(flight.extraBagPriceMinor, flight.currency)} per extra bag, up to {flight.maxExtraBags} per passenger.</p>}
      </section>
      <section>
        <h2>Cancellation policy</h2>
        {flight.cancellationPolicy.length ? <ul>
          {flight.cancellationPolicy.map((tier) => <li key={tier.daysBeforeDeparture}>
            {tier.refundPercentage}% refund when cancelling at least {tier.daysBeforeDeparture} days before departure.
          </li>)}
        </ul> : <p>No cancellation tiers have been published.</p>}
      </section>
    </article>}
  </>;
}
