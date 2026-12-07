"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { bookingUrl, cabinCategories, type Airport, type FlightResults, type FlightSelection } from "./flight-contracts";
import { loadAirports } from "./flight-airports";
import { FlightSummary } from "./flight-summary";
import styles from "./flights.module.css";

function SearchForm({ query, airports, onSearch }: {
  query: string;
  airports: Airport[];
  onSearch: (query: URLSearchParams) => void;
}) {
  const saved = new URLSearchParams(query);
  const [roundTrip, setRoundTrip] = useState(saved.has("returnDate"));
  const [validation, setValidation] = useState<Record<string, string>>({});

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "");
    const adults = Number(value("adults"));
    const children = Number(value("children"));
    const infants = Number(value("infants"));
    const passengers = adults + children + infants;
    const minimum = value("minPrice");
    const maximum = value("maxPrice");
    const minMinor = Math.round(Number(minimum) * 100);
    const maxMinor = Math.round(Number(maximum) * 100);
    const errors: Record<string, string> = {};
    if (value("origin") === value("destination")) errors.destination = "Choose a different arrival airport.";
    if (roundTrip && value("returnDate") < value("departureDate")) errors.returnDate = "Choose a date on or after departure.";
    if (infants > adults) errors.infants = "Each infant must travel with an adult.";
    if (!Number.isSafeInteger(passengers)) errors.adults = "Enter a smaller passenger count.";
    if (minimum && !Number.isSafeInteger(minMinor)) errors.minPrice = "Enter a smaller minimum fare.";
    if (maximum && !Number.isSafeInteger(maxMinor)) errors.maxPrice = "Enter a smaller maximum fare.";
    if (minimum && maximum && minMinor > maxMinor) errors.maxPrice = "Enter a maximum at least as high as the minimum.";
    setValidation(errors);
    if (Object.keys(errors).length) return;

    const params = new URLSearchParams({
      departureAirportCode: value("origin"),
      arrivalAirportCode: value("destination"),
      departureDate: value("departureDate"),
      passengers: String(passengers),
      children: String(children),
      infants: String(infants),
      sortBy: value("sortBy"),
      order: value("order"),
    });
    if (roundTrip) params.set("returnDate", value("returnDate"));
    if (value("cabinCategory")) params.set("cabinCategory", value("cabinCategory"));
    if (minimum) params.set("minPriceMinor", String(minMinor));
    if (maximum) params.set("maxPriceMinor", String(maxMinor));
    onSearch(params);
  }

  const adults = Number(saved.get("passengers") ?? 1) - Number(saved.get("children")) - Number(saved.get("infants"));
  const price = (key: string) => saved.has(key) ? String(Number(saved.get(key)) / 100) : "";

  return <form className={styles.panel} onSubmit={submit}>
    <div className={styles.grid}>
      <label className="field">Trip type
        <select value={roundTrip ? "round" : "one"} onChange={(event) => setRoundTrip(event.target.value === "round")}>
          <option value="one">One-way</option>
          <option value="round">Round-trip</option>
        </select>
      </label>
      {(["origin", "destination"] as const).map((name) => <div className="field" key={name}>
        <label htmlFor={name}>{name === "origin" ? "From" : "To"}</label>
        <select id={name} name={name} required defaultValue={saved.get(name === "origin" ? "departureAirportCode" : "arrivalAirportCode") ?? ""}
          aria-invalid={!!validation[name]} aria-describedby={validation[name] ? `${name}-error` : undefined}>
          <option value="">Choose an airport</option>
          {airports.map((airport) => <option value={airport.iata_code} key={airport.iata_code}>
            {airport.iata_code} · {airport.name} ({airport.time_zone})
          </option>)}
        </select>
        {validation[name] && <small id={`${name}-error`} className="field-error">{validation[name]}</small>}
      </div>)}
      <FormField name="departureDate" label="Departure date" type="date" required defaultValue={saved.get("departureDate") ?? ""} />
      {roundTrip && <FormField name="returnDate" label="Return date" type="date" required
        defaultValue={saved.get("returnDate") ?? ""} error={validation.returnDate} />}
    </div>
    <div className={styles.grid}>
      <FormField name="adults" label="Adults" type="number" min="1" required defaultValue={adults} error={validation.adults} />
      <FormField name="children" label="Children" type="number" min="0" required defaultValue={saved.get("children") ?? "0"} />
      <FormField name="infants" label="Infants" type="number" min="0" required
        defaultValue={saved.get("infants") ?? "0"} error={validation.infants} />
      <label className="field">Cabin
        <select name="cabinCategory" defaultValue={saved.get("cabinCategory") ?? ""}>
          <option value="">Any cabin</option>
          {cabinCategories.map((category) => <option key={category}>{category}</option>)}
        </select>
      </label>
    </div>
    <div className={styles.grid}>
      <FormField name="minPrice" label="Minimum fare (USD)" type="number" min="0" step="0.01"
        defaultValue={price("minPrice")} error={validation.minPrice} />
      <FormField name="maxPrice" label="Maximum fare (USD)" type="number" min="0" step="0.01"
        defaultValue={price("maxPrice")} error={validation.maxPrice} />
      <label className="field">Sort by
        <select name="sortBy" defaultValue={saved.get("sortBy") ?? "price"}>
          <option value="price">Price</option>
          <option value="duration">Duration</option>
          <option value="departureTime">Departure time</option>
        </select>
      </label>
      <label className="field">Order
        <select name="order" defaultValue={saved.get("order") ?? "asc"}>
          <option value="asc">Ascending</option>
          <option value="desc">Descending</option>
        </select>
      </label>
    </div>
    <small className="muted">Fare filters apply to the whole party per leg, before optional bags.</small>
    <div><Button type="submit">Search flights</Button></div>
  </form>;
}

const searchKeys = [
  "departureAirportCode", "arrivalAirportCode", "departureDate", "returnDate",
  "passengers", "children", "infants", "cabinCategory", "minPriceMinor", "maxPriceMinor",
  "sortBy", "order", "page", "returnPage",
];

export function FlightSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const query = new URLSearchParams();
  for (const key of searchKeys) {
    const value = params.get(key);
    if (value) query.set(key, value);
  }
  query.sort();
  const searchQuery = query.has("departureDate") ? query.toString() : "";
  query.delete("page");
  query.delete("returnPage");
  const formQuery = query.toString();
  const [airports, setAirports] = useState<Airport[]>();
  const [airportError, setAirportError] = useState("");
  const [response, setResponse] = useState<{ query: string; results?: FlightResults; error?: string }>();
  const [airportAttempt, retryAirports] = useState(0);
  const [searchAttempt, retrySearch] = useState(0);
  const [selection, setSelection] = useState<{ query: string; outbound?: FlightSelection; inbound?: FlightSelection }>();
  const selected = selection?.query === formQuery ? selection : undefined;

  useEffect(() => {
    const controller = new AbortController();
    loadAirports(controller.signal).then(setAirports, (error) => {
      if (!controller.signal.aborted) setAirportError(errorMessage(error));
    });
    return () => controller.abort();
  }, [airportAttempt]);

  useEffect(() => {
    if (!searchQuery) return;
    const controller = new AbortController();
    api.request<FlightResults>(`/flights/search?${searchQuery}`, { access: "public", signal: controller.signal })
      .then(
        (results) => { if (!controller.signal.aborted) setResponse({ query: searchQuery, results }); },
        (error) => { if (!controller.signal.aborted) setResponse({ query: searchQuery, error: errorMessage(error) }); },
      );
    return () => controller.abort();
  }, [searchQuery, searchAttempt]);

  function navigate(next: URLSearchParams, resetSelection = false) {
    next.sort();
    setResponse(undefined);
    if (resetSelection) setSelection(undefined);
    if (next.toString() === searchQuery) retrySearch((attempt) => attempt + 1);
    else router.push(`/flights?${next}`, { scroll: false });
  }

  const current = response?.query === searchQuery ? response : undefined;
  const results = current?.results;
  const outbound = selected?.outbound;
  const inbound = selected?.inbound;
  const invalidPair = outbound && inbound && inbound.departureAt <= outbound.arrivalAt;
  return <>
    {airportError ? <Alert tone="error" title="Airports could not be loaded">
      <p>{airportError}</p>
      <Button variant="secondary" onClick={() => { setAirportError(""); retryAirports((attempt) => attempt + 1); }}>Try again</Button>
    </Alert> : !airports ? <Skeleton label="Loading airports" /> : airports.length === 0
      ? <PageState title="No airports available" />
      : <SearchForm key={formQuery} query={formQuery} airports={airports} onSearch={(next) => navigate(next, true)} />}
    {searchQuery && <div className={styles.results}>
      {!current && <Skeleton label="Searching flights" />}
      {current?.error && <Alert tone="error" title="Flight search failed">
        <p>{current.error}</p>
        <Button variant="secondary" onClick={() => navigate(new URLSearchParams(searchQuery))}>Try again</Button>
      </Alert>}
      {results && (["outbound", "inbound"] as const).map((leg) => {
        const page = results[leg];
        if (!page) return null;
        const title = leg === "outbound" ? "Outbound flights" : "Return flights";
        return <section key={leg} className={styles.result} aria-labelledby={leg}>
          <h2 id={leg}>{title}</h2>
          {page.data.length === 0 && <PageState title="No matching flights" description="Try changing your airports, dates, or filters." />}
          {page.data.map((flight) => <article key={flight.id} className={styles.result}>
            <h3>{flight.airline.name} · {flight.flightNumber}</h3>
            <FlightSummary flight={flight} party />
            <div className="actions">
              <LinkButton variant="secondary" href={`/flights/${encodeURIComponent(flight.id)}?${searchQuery}`}>Flight details</LinkButton>
              {results.inbound && flight.cabins.map((cabin) => {
                const active = selected?.[leg]?.flightId === flight.id && selected[leg]?.cabinCategory === cabin.category;
                return <Button key={cabin.category} variant={active ? "primary" : "secondary"} aria-pressed={active}
                  aria-label={`${flight.flightNumber} ${cabin.category}`}
                  onClick={() => setSelection({
                    ...selected,
                    query: formQuery,
                    [leg]: { flightId: flight.id, cabinCategory: cabin.category, departureAt: flight.departureAt, arrivalAt: flight.arrivalAt },
                  })}>
                  {active ? "Selected" : "Select"} {cabin.category}
                </Button>;
              })}
            </div>
          </article>)}
          <Pagination meta={page.meta} onPageChange={(number) => {
            const next = new URLSearchParams(searchQuery);
            next.set(leg === "outbound" ? "page" : "returnPage", String(number));
            navigate(next);
          }} />
        </section>;
      })}
      {results?.inbound && <section className={styles.panel} aria-label="Round-trip selection">
        <p role="status">Outbound {outbound ? `selected (${outbound.cabinCategory})` : "required"} · Return {inbound ? `selected (${inbound.cabinCategory})` : "required"}</p>
        {invalidPair && <Alert tone="error">Choose a return flight that departs after the outbound flight arrives.</Alert>}
        {outbound && inbound && !invalidPair && <div><LinkButton href={bookingUrl(formQuery, outbound, inbound)}>Enter passenger details</LinkButton></div>}
      </section>}
    </div>}
  </>;
}
