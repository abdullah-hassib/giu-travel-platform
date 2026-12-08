"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { parsePublicPage } from "@/lib/itineraries/contracts";
import { publicPath, publicSearchQuery } from "@/lib/itineraries/public-search";
import { useResource } from "@/lib/itineraries/use-resource";
import type { Reference } from "@/lib/itineraries/references";
import { errorMessage } from "@/lib/api/errors";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert, PageState } from "../ui/status";
import { Pagination } from "../ui/pagination";
import { ReferenceSelect } from "./reference-select";

export function PublicBrowse() {
  const [filters, setFilters] = useState<Record<string, string>>({}), [page, setPage] = useState(1), [country, setCountry] = useState(""), [city, setCity] = useState("");
  const [countries, setCountries] = useState<Reference[]>([]), [cities, setCities] = useState<Reference[]>([]), [error, setError] = useState("");
  const resource = useResource(publicSearchQuery(filters, page), parsePublicPage, "public", true);
  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    try {
      if ((country && !countries.some((c) => c.id === country)) || (city && !cities.some((c) => c.id === city))) throw new Error("Wait for official location options or clear the unavailable filter.");
      const next = { search: String(data.get("search") ?? "").trim(), countryCode: country, cityId: city, minDays: String(data.get("minDays") ?? ""), maxDays: String(data.get("maxDays") ?? "") };
      publicSearchQuery(next); setFilters(next); setPage(1); setError("");
    } catch (failure) { setError(errorMessage(failure)); }
  }
  return <div className="container itinerary-public itinerary-page"><header><p className="eyebrow">Journeys worth sharing</p><h1>Explore itineraries</h1><p className="lead">Discover public day-by-day plans and make a private copy of your own.</p></header>
    <form className="admin-filters itinerary-panel" aria-label="Public itinerary filters" onSubmit={search} noValidate>
      <FormField label="Title, country or city" name="search" type="search" />
      <ReferenceSelect kind="countries" label="Country" value={country} onOptions={setCountries} onChange={(v) => { setCountry(v[0] ?? ""); setCity(""); setCities([]); }} />
      <ReferenceSelect kind="cities" label="City" countryCodes={country ? [country] : undefined} value={city} onOptions={setCities} onChange={(v) => setCity(v[0] ?? "")} />
      <FormField label="Minimum days" name="minDays" inputMode="numeric" /><FormField label="Maximum days" name="maxDays" inputMode="numeric" />
      <Button type="submit">Search itineraries</Button><Button type="button" variant="quiet" onClick={(event) => { event.currentTarget.form?.reset(); setCountry(""); setCity(""); setFilters({}); setPage(1); setError(""); }}>Clear filters</Button>
    </form>{error && <Alert tone="error">{error}</Alert>}
    {resource.loading || resource.error || !resource.value?.data.length ? <PageState loading={resource.loading} title={resource.loading ? "Loading public itineraries…" : resource.error ? "Public itineraries unavailable" : "No matching public itineraries"} description={resource.error || undefined} action={resource.error ? <Button onClick={resource.refresh}>Try again</Button> : undefined} /> : <ul className="itinerary-list">{resource.value.data.map((trip) => <li className="itinerary-panel" key={trip.id}><h2><Link className="text-link" href={publicPath(trip.id)}>{trip.title}</Link></h2><p>By {trip.author.name}</p><p>{trip.countryCodes.join(", ")} · {trip.days.length} days · starts {trip.startDate}</p><p>{trip.cityGroups.map((g) => `${g.cityName} (${g.dayCount} days)`).join(" → ") || "No days planned."}</p></li>)}</ul>}
    {resource.value && <Pagination meta={resource.value.meta} onPageChange={setPage} />}<Button variant="quiet" disabled={resource.loading} onClick={resource.refresh}>Refresh public itineraries</Button>
  </div>;
}
