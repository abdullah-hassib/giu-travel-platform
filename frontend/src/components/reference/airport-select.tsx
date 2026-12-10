"use client";
import { useId, useState } from "react";
import type { Airport } from "@/lib/reference/types";

/** Receives the validated official airport list loaded once by the parent form.
 * Filtering retains the selected airport; the option value is always IATA. */
export function AirportSelect({ airports, label, name, value, onChange, required, disabled, error }: {
  airports: Airport[]; label: string; name?: string; value: string; onChange: (iata: string) => void;
  required?: boolean; disabled?: boolean; error?: string;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const text = (a: Airport) => `${a.iata_code} · ${a.name} · ${a.city_id}, ${a.country_code} (${a.time_zone})`;
  const filtered = airports.filter(a => text(a).toLowerCase().includes(query.trim().toLowerCase()));
  const visible = airports.filter(a => filtered.includes(a) || a.iata_code === value);
  return <div className="field">
    <label htmlFor={id}>{label}</label>
    <input type="search" aria-label={`Filter choices (${name ?? label})`} placeholder="Search airport or IATA" value={query} onChange={e => setQuery(e.target.value)} disabled={disabled} />
    <select id={id} name={name} value={value} required={required} disabled={disabled} onChange={e => onChange(e.target.value)} aria-invalid={!!error} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}>
      <option value="">Choose an airport</option>
      {visible.map(a => <option key={a.iata_code} value={a.iata_code}>{text(a)}</option>)}
    </select>
    <small id={`${id}-help`} role="status" className="muted">{filtered.length ? "Official airport and IANA time zone." : "No airport matches your search."}</small>
    {error && <small id={`${id}-error`} className="field-error">{error}</small>}
  </div>;
}
