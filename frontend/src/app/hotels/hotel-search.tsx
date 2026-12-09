"use client";

import Link from "next/link";
import { useCallback, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, LinkButton } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Pagination } from "@/components/ui/pagination";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { ReferenceSelect } from "@/components/itineraries/reference-select";
import { HotelPhoto, RatingLine, Stars } from "@/components/hotels/hotel-ui";
import { useResource } from "@/lib/itineraries/use-resource";
import { asHotelResults, isDate, money, nightsBetween, plural, stayLabel, todayIso } from "@/lib/hotels/contracts";
import { usePlaces } from "@/lib/hotels/places";
import styles from "./hotels.module.css";

// The real HotelSearchDto query names (hotels/dto/hotel.dto.ts).
const SEARCH_KEYS = ["countryCode", "cityId", "checkIn", "checkOut", "guests", "rooms", "minPriceMinor", "maxPriceMinor", "minRating", "sortBy", "order", "page"];

export function HotelSearch() {
  const router = useRouter();
  const params = useSearchParams();
  const query = new URLSearchParams();
  for (const key of SEARCH_KEYS) { const value = params.get(key); if (value) query.set(key, value); }
  const ready = isDate(query.get("checkIn")) && isDate(query.get("checkOut")) && (query.has("cityId") || query.has("countryCode"));
  const results = useResource(ready ? `/hotels/search?${query}` : null, asHotelResults, "public");
  const { city, country } = usePlaces();

  function go(next: URLSearchParams) { router.push(`/hotels?${next}`, { scroll: false }); }

  const where = query.get("cityId") ? city(query.get("cityId")!) : query.get("countryCode") ? country(query.get("countryCode")!) : "";
  const nights = ready ? nightsBetween(query.get("checkIn")!, query.get("checkOut")!) : 0;
  // The whole search travels with the hotel link, so "Back to results" restores it exactly.
  const detailQuery = query.toString();

  return <>
    <SearchForm key={query.toString()} saved={query} onSearch={go} />
    {!ready && <PageState title="Where are you headed?" description="Choose a country or city and your dates. We only show hotels with enough rooms free for your whole stay." />}
    {ready && <section aria-labelledby="results-title" aria-busy={results.loading || undefined}>
      <div className={styles.summary}>
        <span id="results-title"><strong>Stays in {where}</strong></span>
        <span>{stayLabel(query.get("checkIn")!, query.get("checkOut")!)} · {plural(nights, "night")} · {plural(Number(query.get("guests") ?? 1), "guest")} · {plural(Number(query.get("rooms") ?? 1), "room")}</span>
      </div>
      {results.loading && <Skeleton label="Searching hotels" />}
      {results.error && <Alert tone="error" title="Hotel search failed"><p>{results.error}</p><Button variant="secondary" onClick={results.refresh}>Try again</Button></Alert>}
      {results.value && results.value.data.length === 0 && <PageState title="No stays match yet"
        description="No hotel has enough free rooms for these dates and guests. Try other dates, fewer rooms, a wider area or looser price and rating filters." />}
      {results.value && results.value.data.length > 0 && <ol className={styles.listings}>
        {results.value.data.map((hotel, index) => {
          const href = `/hotels/${hotel.id}?${detailQuery}`;
          const number = (results.value!.meta.page - 1) * results.value!.meta.limit + index + 1;
          return <li key={hotel.id} className={styles.listing}>
            <Link href={href} tabIndex={-1} aria-hidden="true"><HotelPhoto url={hotel.image} name={hotel.name} /></Link>
            <div>
              <span className={styles.listingNumber}>No. {String(number).padStart(2, "0")} · <Stars count={hotel.starRating} /></span>
              <h2><Link href={href}>{hotel.name}</Link></h2>
              <p className={styles.place}>{hotel.address} · {city(hotel.cityId)}, {country(hotel.countryCode)}</p>
              <p className={styles.fit}>{plural(hotel.freeRooms, "room")} free for your whole stay.</p>
              <RatingLine average={hotel.averageRating} count={hotel.ratingCount} />
            </div>
            <div className={styles.margin}>
              <small>Cheapest room</small>
              <p className={styles.price}>{money(hotel.pricePerNightMinor, hotel.currency)} <span>/ night</span></p>
              <LinkButton href={href} variant="secondary" aria-label={`See rooms at ${hotel.name}`}>See rooms <span aria-hidden="true">↗</span></LinkButton>
            </div>
          </li>;
        })}
      </ol>}
      {results.value && <Pagination meta={results.value.meta} pending={results.loading} onPageChange={(page) => { const next = new URLSearchParams(query); next.set("page", String(page)); go(next); }} />}
    </section>}
  </>;
}

function SearchForm({ saved, onSearch }: { saved: URLSearchParams; onSearch: (query: URLSearchParams) => void }) {
  const [countryCode, setCountryCode] = useState(saved.get("countryCode") ?? "");
  const [cityId, setCityId] = useState(saved.get("cityId") ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const ignoreOptions = useCallback(() => {}, []);
  const today = todayIso();
  const usd = (key: string) => saved.has(key) ? String(Number(saved.get(key)) / 100) : "";
  const filtersUsed = ["minPriceMinor", "maxPriceMinor", "minRating"].some((key) => saved.has(key)) || saved.get("sortBy") === "rating";

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const value = (key: string) => String(data.get(key) ?? "").trim();
    const checkIn = value("checkIn"), checkOut = value("checkOut");
    const guests = Number(value("guests")), rooms = Number(value("rooms"));
    const min = value("minPrice"), max = value("maxPrice");
    const next: Record<string, string> = {};
    // Same rules as the backend (HTL-11), checked before any request is sent.
    if (!countryCode) next.country = "Choose a country.";
    if (!isDate(checkIn)) next.checkIn = "Choose a check-in date.";
    else if (checkIn < today) next.checkIn = "Check-in cannot be in the past.";
    if (!isDate(checkOut)) next.checkOut = "Choose a check-out date.";
    else if (isDate(checkIn) && checkOut <= checkIn) next.checkOut = "Check-out must be after check-in.";
    if (!Number.isInteger(guests) || guests < 1 || guests > 100) next.guests = "Enter 1 to 100 guests.";
    if (!Number.isInteger(rooms) || rooms < 1 || rooms > 20) next.rooms = "Enter 1 to 20 rooms.";
    else if (!next.guests && rooms > guests) next.rooms = "Each room needs at least one guest.";
    if (min && !(Number(min) >= 0)) next.minPrice = "Enter a price of 0 or more.";
    if (max && !(Number(max) >= 0)) next.maxPrice = "Enter a price of 0 or more.";
    if (min && max && Number(min) > Number(max)) next.maxPrice = "The maximum must be at least the minimum.";
    setErrors(next);
    if (Object.keys(next).length) return;

    const query = new URLSearchParams({ countryCode, checkIn, checkOut, guests: String(guests), rooms: String(rooms) });
    if (cityId) query.set("cityId", cityId);
    if (min) query.set("minPriceMinor", String(Math.round(Number(min) * 100)));
    if (max) query.set("maxPriceMinor", String(Math.round(Number(max) * 100)));
    if (value("minRating")) query.set("minRating", value("minRating"));
    query.set("sortBy", value("sortBy") || "price");
    if (value("order")) query.set("order", value("order"));
    onSearch(query);
  }

  return <form className={styles.search} onSubmit={submit} noValidate aria-label="Hotel search">
    <div className={styles.searchRow}>
      <div>
        <ReferenceSelect kind="countries" label="Country" value={countryCode} onOptions={ignoreOptions}
          onChange={([code]) => { setCountryCode(code ?? ""); setCityId(""); }} />
        {errors.country && <small className="field-error" role="alert">{errors.country}</small>}
      </div>
      {countryCode ? <ReferenceSelect kind="cities" label="City" countryCodes={[countryCode]} value={cityId} onOptions={ignoreOptions}
        onChange={([id]) => setCityId(id ?? "")} />
        : <div className="field"><label htmlFor="city-placeholder">City</label><select id="city-placeholder" disabled><option>Choose a country first</option></select><small className="muted">Optional: leave empty to search the whole country.</small></div>}
      <FormField name="checkIn" label="Check-in" type="date" min={today} required defaultValue={saved.get("checkIn") ?? ""} error={errors.checkIn} />
      <FormField name="checkOut" label="Check-out" type="date" min={today} required defaultValue={saved.get("checkOut") ?? ""} error={errors.checkOut} />
      <FormField name="guests" label="Guests" type="number" min={1} max={100} required defaultValue={saved.get("guests") ?? "2"} error={errors.guests} />
      <FormField name="rooms" label="Rooms" type="number" min={1} max={20} required defaultValue={saved.get("rooms") ?? "1"} error={errors.rooms} />
    </div>
    <details open={filtersUsed || undefined}>
      <summary>Price, rating and order</summary>
      <div className={styles.searchRow}>
        <FormField name="minPrice" label="Min price per night (USD)" type="number" min={0} step="0.01" defaultValue={usd("minPriceMinor")} error={errors.minPrice} />
        <FormField name="maxPrice" label="Max price per night (USD)" type="number" min={0} step="0.01" defaultValue={usd("maxPriceMinor")} error={errors.maxPrice} />
        <div className="field"><label htmlFor="minRating">Guest rating</label>
          <select id="minRating" name="minRating" defaultValue={saved.get("minRating") ?? ""}>
            <option value="">Any rating</option>
            {[4, 3, 2, 1].map((rating) => <option key={rating} value={rating}>{rating}+ out of 5</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="sortBy">Sort by</label>
          <select id="sortBy" name="sortBy" defaultValue={saved.get("sortBy") ?? "price"}>
            <option value="price">Price per night</option><option value="rating">Guest rating</option>
          </select>
        </div>
        <div className="field"><label htmlFor="order">Order</label>
          <select id="order" name="order" defaultValue={saved.get("order") ?? ""}>
            <option value="">Default (cheapest / best first)</option><option value="asc">Low to high</option><option value="desc">High to low</option>
          </select>
        </div>
      </div>
    </details>
    <div className={styles.searchActions}>
      <small>Prices are in USD for the cheapest room that is free on every night. A rating filter leaves out unrated hotels.</small>
      <Button type="submit">Search stays</Button>
    </div>
  </form>;
}
