"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { loadAirports } from "../../../flights/flight-airports";
import { cabinCategories, type Airport } from "../../../flights/flight-contracts";
import styles from "../../../flights/flights.module.css";
import type { AssignedFlight } from "../airline-contracts";
import { CabinFields, cabinErrors, readCabin } from "./cabin-fields";

interface EditorProps {
  flight?: AssignedFlight;
  onClose: () => void;
  onSave: (message: string) => void;
}

function localInput(instant: string, airport: Airport | undefined) {
  if (!airport) return "";
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: airport.time_zone,
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}T${value("hour")}:${value("minute")}`;
}

function ScheduleForm({ airports, flight, onClose, onSave }: EditorProps & { airports: Airport[] }) {
  const [departureCode, setDepartureCode] = useState(flight?.departureAirportId ?? "");
  const [arrivalCode, setArrivalCode] = useState(flight?.arrivalAirportId ?? "");
  const [departureOverride, setDepartureOverride] = useState<string>();
  const [arrivalOverride, setArrivalOverride] = useState<string>();
  const [categories, setCategories] = useState<(typeof cabinCategories)[number][]>(["Economy"]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [pending, setPending] = useState(false);
  const departure = airports.find((airport) => airport.iata_code === departureCode);
  const arrival = airports.find((airport) => airport.iata_code === arrivalCode);
  const savedDeparture = flight ? localInput(flight.departureAt, departure) : "";
  const savedArrival = flight ? localInput(flight.arrivalAt, arrival) : "";
  const departureLocalDateTime = departureOverride ?? savedDeparture;
  const arrivalLocalDateTime = arrivalOverride ?? savedArrival;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setProblem("");
    const form = new FormData(event.currentTarget);
    const validation: Record<string, string> = {};
    if (departureCode === arrivalCode) validation.arrivalCode = "Choose a different arrival airport.";
    const cabins = flight ? [] : categories.map((category) => readCabin(form, category));
    for (const cabin of cabins) Object.assign(validation, cabinErrors(cabin));
    setErrors(validation);
    if (Object.keys(validation).length) return;

    const fields = {
      departureAirportCode: departureCode,
      arrivalAirportCode: arrivalCode,
      departureLocalDateTime,
      arrivalLocalDateTime,
    };
    const patch = flight ? {
      ...(departureCode !== flight.departureAirportId && { departureAirportCode: departureCode }),
      ...(arrivalCode !== flight.arrivalAirportId && { arrivalAirportCode: arrivalCode }),
      ...(departureLocalDateTime !== savedDeparture && { departureLocalDateTime }),
      ...(arrivalLocalDateTime !== savedArrival && { arrivalLocalDateTime }),
    } : undefined;
    if (patch && !Object.keys(patch).length) {
      setProblem("Change an airport or time before saving.");
      return;
    }

    setPending(true);
    try {
      const updated = flight
        ? await api.request<AssignedFlight>(`/flights/${encodeURIComponent(flight.id)}`, { method: "PATCH", json: patch })
        : await api.request<AssignedFlight>("/flights", {
          method: "POST",
          json: { ...fields, flightNumber: String(form.get("flightNumber")).trim().toUpperCase(), cabins },
        });
      onSave(flight ? `Schedule updated for ${updated.flightNumber}.` : `Flight ${updated.flightNumber} created.`);
    } catch (error) {
      setProblem(errorMessage(error));
    } finally {
      setPending(false);
    }
  }

  return <form className={styles.bookingFields} onSubmit={(event) => void submit(event)}>
    <fieldset className={styles.bookingFields} disabled={pending}>
      {!flight && <FormField label="Flight number" name="flightNumber" required maxLength={10}
        pattern={"[A-Za-z0-9\\-]+"} hint="Letters, numbers, or hyphens" />}
      <div className={styles.grid}>
        <div className="field">
          <label htmlFor="schedule-origin">Departure airport</label>
          <select id="schedule-origin" value={departureCode} required onChange={(event) => setDepartureCode(event.target.value)}>
            <option value="">Choose an airport</option>
            {airports.map((airport) => <option key={airport.iata_code} value={airport.iata_code}>
              {airport.iata_code} · {airport.name}
            </option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="schedule-destination">Arrival airport</label>
          <select id="schedule-destination" value={arrivalCode} required onChange={(event) => setArrivalCode(event.target.value)}
            aria-invalid={!!errors.arrivalCode} aria-describedby={errors.arrivalCode ? "schedule-airport-error" : undefined}>
            <option value="">Choose an airport</option>
            {airports.map((airport) => <option key={airport.iata_code} value={airport.iata_code}>
              {airport.iata_code} · {airport.name}
            </option>)}
          </select>
          {errors.arrivalCode && <small id="schedule-airport-error" className="field-error">{errors.arrivalCode}</small>}
        </div>
        <FormField label="Local departure time" type="datetime-local" required value={departureLocalDateTime}
          hint={departure?.time_zone ?? "Choose a departure airport for the time zone."}
          onChange={(event) => setDepartureOverride(event.target.value)} />
        <FormField label="Local arrival time" type="datetime-local" required value={arrivalLocalDateTime}
          hint={arrival?.time_zone ?? "Choose an arrival airport for the time zone."}
          onChange={(event) => setArrivalOverride(event.target.value)} />
      </div>
      {!flight && <section className={styles.bookingFields} aria-labelledby="new-flight-cabins">
        <h3 id="new-flight-cabins">Cabins</h3>
        <div className="actions">{cabinCategories.map((category) => {
          const selected = categories.includes(category);
          return <Button key={category} type="button" variant={selected ? "primary" : "secondary"}
            aria-pressed={selected} disabled={selected && categories.length === 1}
            onClick={() => setCategories((current) => selected ? current.filter((item) => item !== category) : [...current, category])}>
            {category}
          </Button>;
        })}</div>
        {categories.map((category) => <fieldset key={category} className={styles.result}>
          <legend>{category}</legend>
          <CabinFields category={category} errors={errors} />
        </fieldset>)}
      </section>}
    </fieldset>
    {problem && <Alert tone="error">{problem}</Alert>}
    <div className="actions">
      <Button type="submit" pending={pending}>{flight ? "Save schedule" : "Create flight"}</Button>
      <Button type="button" variant="secondary" disabled={pending} onClick={onClose}>Close editor</Button>
    </div>
  </form>;
}

export function FlightEditor(props: EditorProps) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [airports, setAirports] = useState<Airport[]>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  useEffect(() => { heading.current?.focus(); }, []);

  useEffect(() => {
    const controller = new AbortController();
    loadAirports(controller.signal).then(
      (result) => { if (!controller.signal.aborted) setAirports(result); },
      (failure) => { if (!controller.signal.aborted) setError(errorMessage(failure)); },
    );
    return () => controller.abort();
  }, [attempt]);

  return <section className={styles.panel} aria-labelledby="flight-editor">
    <h2 id="flight-editor" tabIndex={-1} ref={heading}>{props.flight ? `Edit ${props.flight.flightNumber} schedule` : "Schedule a flight"}</h2>
    {error ? <Alert tone="error">{error}
      <div className="actions">
        <Button type="button" onClick={() => { setError(""); retry((count) => count + 1); }}>Retry airport lookup</Button>
        <Button type="button" variant="secondary" onClick={props.onClose}>Close editor</Button>
      </div>
    </Alert> : !airports ? <Skeleton label="Loading airports" /> : airports.length < 2
      ? <Alert>At least two official airports are required to schedule a flight.
        <div><Button type="button" variant="secondary" onClick={props.onClose}>Close editor</Button></div>
      </Alert> : <ScheduleForm {...props} airports={airports} />}
  </section>;
}
