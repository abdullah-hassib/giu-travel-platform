"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { Pagination } from "@/components/ui/pagination";
import { PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import { errorMessage } from "@/lib/api/errors";
import { fare } from "../../flights/flight-summary";
import styles from "../../flights/flights.module.css";
import { bookingGroup, bookingGroups, bookingPage, bookingsUrl, type FlightBooking } from "./booking-contracts";

export function BookingList() {
  const params = useSearchParams();
  const router = useRouter();
  const group = bookingGroup(params.get("group"));
  const page = bookingPage(params.get("page"));
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ key: string; result?: PageResult<FlightBooking>; error?: string }>();
  const key = `${group}-${page}-${attempt}`;

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ group, page: String(page) });
    api.request<PageResult<FlightBooking>>(`/flight-bookings?${query}`, { signal: controller.signal }).then(
      (result) => { if (!controller.signal.aborted) setResponse({ key, result }); },
      (error) => { if (!controller.signal.aborted) setResponse({ key, error: errorMessage(error) }); },
    );
    return () => controller.abort();
  }, [group, page, key]);

  const current = response?.key === key ? response : undefined;
  const result = current?.result;
  const listUrl = bookingsUrl(group, page);
  const returnQuery = listUrl.slice(listUrl.indexOf("?"));

  return <>
    <nav className="actions" aria-label="Flight booking groups">
      {bookingGroups.map((item) => <LinkButton key={item} variant={item === group ? "primary" : "secondary"}
        aria-current={item === group ? "page" : undefined} href={bookingsUrl(item)}>{item}</LinkButton>)}
    </nav>
    <div className={styles.results}>
      {!current && <Skeleton label={`Loading ${group.toLowerCase()} bookings`} />}
      {current?.error && <PageState title="Flight bookings could not be loaded" description={current.error}
        action={<Button onClick={() => retry((count) => count + 1)}>Try again</Button>} />}
      {result && result.data.length === 0 && <PageState title={`No ${group.toLowerCase()} flight bookings`}
        action={page > 1 ? <LinkButton variant="secondary" href={bookingsUrl(group)}>Back to first page</LinkButton>
          : group === "Upcoming" ? <LinkButton href="/flights">Find flights</LinkButton> : undefined} />}
      {result?.data.map((booking) => <article key={booking.id} className={styles.result}>
        <header>
          <h2>{booking.reference ? `Booking ${booking.reference}` : "Flight booking"}</h2>
          <p className="muted">{booking.status} · {booking.passengers.length} {booking.passengers.length === 1 ? "passenger" : "passengers"}</p>
        </header>
        <ul className={styles.cabins}>{booking.segments.map((leg) => <li key={leg.flightId}>
          <strong>{leg.departureAirportCode} to {leg.arrivalAirportCode}</strong>
          <span>{leg.airlineName} {leg.flightNumber} · {leg.cabinCategory}</span>
          <time dateTime={leg.departureLocalDate}>{leg.departureLocalDate}</time>
        </li>)}</ul>
        <div className="actions">
          <strong>{fare(booking.totalAmountMinor, booking.currency)}</strong>
          <LinkButton variant="secondary" href={`/my/flight-bookings/${encodeURIComponent(booking.id)}${returnQuery}`}>View booking</LinkButton>
        </div>
      </article>)}
      {result && <Pagination meta={result.meta} onPageChange={(next) => router.push(bookingsUrl(group, next))} />}
    </div>
  </>;
}
