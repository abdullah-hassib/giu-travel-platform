"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { checkoutPath } from "@/lib/checkout/navigation";
import { isId } from "@/lib/checkout/contracts";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import type { Flight } from "../flight-contracts";
import { fare, FlightSummary } from "../flight-summary";
import styles from "../flights.module.css";

type PassengerType = "Adult" | "Child" | "Infant";
type Leg = { flightId: string; category: string; flight: Flight; cabin: Flight["cabins"][number] };
type Segment = {
  flightId: string;
  flightNumber: string;
  departureAirportCode: string;
  arrivalAirportCode: string;
  cabinCategory: string;
  baseFareMinor: number;
  segmentTotalMinor: number;
};
type Price = { segments: Segment[]; totalAmountMinor: number; currency: "USD" };
type SeatHold = { booking: Price & { id: string }; hold: { expiresAt: string } };
type Passenger = {
  passengerType: PassengerType;
  fullName: string;
  dateOfBirth: string;
  identityDocumentNumber: string;
  extraBags: number;
  extraBagWeightsKg: number[];
};
type BookingInput = {
  flightId: string;
  cabinCategory: string;
  returnFlightId?: string;
  returnCabinCategory?: string;
  passengers: Passenger[];
};

async function loadLeg(flightId: string, category: string, signal: AbortSignal): Promise<Leg> {
  const flight = await api.request<Flight>(`/flights/${encodeURIComponent(flightId)}`, { access: "public", signal });
  const cabin = flight.cabins.find((option) => option.category === category);
  if (!cabin || flight.status !== "Scheduled") throw new Error("A selected flight or cabin is unavailable. Choose a different flight.");
  return { flightId, category, flight, cabin };
}

function passengerTypeAt(birth: string, departure: string): PassengerType | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || birth > departure) return undefined;
  const birthdayPassed = departure.slice(5) >= birth.slice(5);
  const age = Number(departure.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(!birthdayPassed);
  if (age >= 12) return "Adult";
  if (age >= 2) return "Child";
  return "Infant";
}

function PassengerFields({ index, type, maxBags, maxWeight, departure, errors }: {
  index: number;
  type: PassengerType;
  maxBags: number;
  maxWeight: number;
  departure: string;
  errors: Record<string, string>;
}) {
  const [bags, setBags] = useState(0);
  const prefix = `passenger-${index}`;
  return <fieldset className={styles.panel}>
    <legend>{type} · Passenger {index + 1}</legend>
    <div className={styles.grid}>
      <FormField name={`${prefix}-name`} label="Full name" maxLength={150} error={errors.name} required />
      <FormField name={`${prefix}-birth`} label="Date of birth" type="date" max={departure} error={errors.birth} required />
      <FormField name={`${prefix}-document`} label="Passport or ID number" maxLength={100} error={errors.document} required />
      <FormField name={`${prefix}-bags`} label="Extra bags" hint={`Up to ${maxBags} per passenger`}
        type="number" min={0} max={maxBags} defaultValue={0} required
        onChange={(event) => {
          const count = event.currentTarget.valueAsNumber;
          setBags(Number.isSafeInteger(count) && count > 0 && count <= maxBags ? count : 0);
        }} />
      {Array.from({ length: bags }, (_, bag) => <FormField key={bag} name={`${prefix}-weight-${bag}`}
        label={`Extra bag ${bag + 1} weight (kg)`} type="number" min="0.01" max={maxWeight} step="0.01" required />)}
    </div>
  </fieldset>;
}

function BookingPrice({ price }: { price: Price }) {
  return <>
    <ul className={styles.cabins}>{price.segments.map((segment) => <li key={segment.flightId}>
      <strong>{segment.flightNumber} · {segment.departureAirportCode} to {segment.arrivalAirportCode}</strong>
      <span>{segment.cabinCategory} · Fare {fare(segment.baseFareMinor, price.currency)}</span>
      <span>Extra baggage {fare(segment.segmentTotalMinor - segment.baseFareMinor, price.currency)}</span>
      <span>Segment total {fare(segment.segmentTotalMinor, price.currency)}</span>
    </li>)}</ul>
    <p><strong>Total {fare(price.totalAmountMinor, price.currency)}</strong></p>
  </>;
}

function HoldSummary({ result }: { result: SeatHold }) {
  const expires = Date.parse(result.hold.expiresAt);
  const [expired, setExpired] = useState(() => Date.now() >= expires);
  useEffect(() => {
    const timeout = setTimeout(() => setExpired(true), Math.max(0, expires - Date.now()));
    return () => clearTimeout(timeout);
  }, [expires]);

  return <section className={styles.panel}>
    <h2>{expired ? "Seat hold expired" : "Seats held · Payment pending"}</h2>
    <BookingPrice price={result.booking} />
    <p>Booking ID <strong>{result.booking.id}</strong></p>
    <p>Hold expiry <time dateTime={result.hold.expiresAt}>{new Date(expires).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" })}</time> (your local time)</p>
    {expired ? <Alert>Start a new search to check current availability.</Alert> : isId(result.booking.id) ? <LinkButton href={checkoutPath("flight", result.booking.id, `/my/flight-bookings/${result.booking.id}`)}>Continue to checkout</LinkButton> : <Alert tone="error">The service returned an invalid booking reference. Open your bookings to recover the hold.</Alert>}
  </section>;
}

function BookingForm({ legs, adults, childCount, infants }: {
  legs: Leg[];
  adults: number;
  childCount: number;
  infants: number;
}) {
  const outbound = legs[0];
  const inbound = legs[1];
  const departure = outbound.flight.departureLocalDateTime.slice(0, 10);
  const maxBags = Math.min(...legs.map((leg) => leg.flight.maxExtraBags ?? 0));
  const maxWeight = Math.min(...legs.map((leg) => leg.cabin.maxWeightPerBag));
  const types: PassengerType[] = [
    ...Array<PassengerType>(adults).fill("Adult"),
    ...Array<PassengerType>(childCount).fill("Child"),
    ...Array<PassengerType>(infants).fill("Infant"),
  ];
  const [errors, setErrors] = useState<Record<string, string>[]>([]);
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const [quote, setQuote] = useState<{ input: BookingInput; price: Price }>();
  const [hold, setHold] = useState<SeatHold>();
  const [uncertainHold, setUncertainHold] = useState(false);

  async function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || quote || hold) return;
    const form = new FormData(event.currentTarget);
    const fields: Record<string, string>[] = [];
    const passengers = types.map((type, index): Passenger => {
      const field = (name: string) => String(form.get(`passenger-${index}-${name}`) ?? "").trim();
      const fullName = field("name");
      const dateOfBirth = field("birth");
      const identityDocumentNumber = field("document");
      const extraBags = Number(field("bags"));
      const errors: Record<string, string> = {};
      if (!fullName) errors.name = "Enter the passenger’s full name.";
      if (!identityDocumentNumber) errors.document = "Enter a passport or ID number.";
      if (passengerTypeAt(dateOfBirth, departure) !== type) {
        errors.birth = `${type} age on departure must be ${type === "Adult" ? "12 or older" : type === "Child" ? "2 to 11" : "under 2"}.`;
      }
      fields.push(errors);
      return {
        passengerType: type, fullName, dateOfBirth, identityDocumentNumber, extraBags,
        extraBagWeightsKg: Array.from({ length: extraBags }, (_, bag) => Number(field(`weight-${bag}`))),
      };
    });
    setErrors(fields);
    setProblem("");
    if (fields.some((field) => Object.keys(field).length)) return;

    const input = {
      flightId: outbound.flightId,
      cabinCategory: outbound.category,
      ...(inbound && { returnFlightId: inbound.flightId, returnCabinCategory: inbound.category }),
      passengers,
    };
    setPending(true);
    try {
      const price = await api.request<Price>("/flight-bookings", { method: "POST", json: input });
      setQuote({ input, price });
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  async function reserve() {
    if (!quote || pending || hold || uncertainHold) return;
    setPending(true);
    setProblem("");
    try {
      setHold(await api.request<SeatHold>("/flight-bookings/hold", { method: "POST", json: quote.input }));
      setQuote(undefined);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status >= 500 || error.status === 408) {
        setUncertainHold(true);
        setProblem("The server could not confirm the hold outcome. Wait 10 minutes before trying another hold.");
      } else {
        setProblem(errorMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  if (hold) return <HoldSummary result={hold} />;
  const estimate = legs.reduce((total, leg) => total + (adults + childCount) * leg.cabin.pricePerSeatMinor
    + infants * Math.round(leg.cabin.pricePerSeatMinor / 10), 0);
  return <div className={styles.results}>
    {legs.map((leg, index) => <section key={leg.flightId} className={styles.panel}>
      <h2>{index === 0 ? "Outbound" : "Return"} · {leg.flight.airline.name} {leg.flight.flightNumber}</h2>
      <FlightSummary flight={{ ...leg.flight, cabins: [leg.cabin] }} />
    </section>)}
    <form className={styles.results} onSubmit={(event) => void review(event)} hidden={!!quote}>
      <fieldset className={styles.bookingFields} disabled={pending || !!quote}>
        {types.map((type, index) => <PassengerFields key={index} index={index} type={type} departure={departure}
          maxBags={maxBags} maxWeight={maxWeight} errors={errors[index] ?? {}} />)}
        <p>Estimated fare before extra bags <strong>{fare(estimate, "USD")}</strong>. Review the server price before holding seats.</p>
        {!quote && problem && <Alert tone="error">{problem}</Alert>}
        <div><Button type="submit" pending={pending}>Review price</Button></div>
      </fieldset>
    </form>
    {quote && <section className={styles.panel}>
      <h2>Review your trip</h2>
      <BookingPrice price={quote.price} />
      {problem && <Alert tone="error">{problem}</Alert>}
      <div className="actions">
        <Button type="button" variant="secondary" disabled={pending || uncertainHold} onClick={() => { setProblem(""); setQuote(undefined); }}>Edit passenger details</Button>
        <Button type="button" pending={pending} disabled={uncertainHold} onClick={() => void reserve()}>Hold seats</Button>
      </div>
    </section>}
  </div>;
}

export function FlightBooking() {
  const search = useSearchParams();
  const flightId = search.get("flightId") ?? "";
  const category = search.get("outboundCabin") ?? "";
  const returnId = search.get("returnFlightId") ?? "";
  const returnCategory = search.get("returnCabinCategory") ?? "";
  const roundTrip = search.has("returnDate");
  const children = Number(search.get("children") ?? 0);
  const infants = Number(search.get("infants") ?? 0);
  const passengers = Number(search.get("passengers") ?? 1);
  const adults = passengers - children - infants;
  const returnSearch = new URLSearchParams(search.toString());
  for (const key of ["flightId", "outboundCabin", "returnFlightId", "returnCabinCategory"]) returnSearch.delete(key);
  const back = <LinkButton href={`/flights?${returnSearch}`} variant="secondary">Back to flight search</LinkButton>;
  const [attempt, retry] = useState(0);
  const [response, setResponse] = useState<{ key: string; legs?: Leg[]; error?: string }>();
  const key = JSON.stringify([flightId, category, returnId, returnCategory, attempt]);
  const valid = !!flightId && !!category && (roundTrip ? !!returnId && !!returnCategory : !returnId && !returnCategory);

  useEffect(() => {
    if (!valid) return;
    const controller = new AbortController();
    const { signal } = controller;
    const legs = [loadLeg(flightId, category, signal)];
    if (returnId) legs.push(loadLeg(returnId, returnCategory, signal));
    Promise.all(legs).then(
      (legs) => { if (!signal.aborted) setResponse({ key, legs }); },
      (error) => { if (!signal.aborted) setResponse({ key, error: errorMessage(error) }); },
    );
    return () => controller.abort();
  }, [valid, key, flightId, category, returnId, returnCategory]);

  const current = response?.key === key ? response : undefined;
  if (!valid || ![adults, children, infants, passengers].every(Number.isSafeInteger)
    || adults < 1 || children < 0 || infants < 0 || infants > adults) {
    return <PageState title="Choose a flight and cabin for each leg" action={back} />;
  }
  if (current?.error) return <PageState title="Could not load selected flights" description={current.error}
    action={<>{back}<Button onClick={() => retry((count) => count + 1)}>Try again</Button></>} />;
  if (!current?.legs) return <Skeleton label="Loading selected flights" />;
  if (current.legs.some((leg) => adults + children > leg.cabin.availableSeats)) {
    return <PageState title="This cabin has too few seats for your party" action={back} />;
  }
  return <>{back}<BookingForm key={`${key}-${adults}-${children}-${infants}`} legs={current.legs} adults={adults} childCount={children} infants={infants} /></>;
}
