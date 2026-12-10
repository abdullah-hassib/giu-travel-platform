"use client";
import { useEffect, useId, useState, type ComponentProps } from "react";
import { references, type Reference, type ReferenceKind } from "@/lib/itineraries/references";
import { errorMessage } from "@/lib/api/errors";
import { Button } from "../ui/button";

// Shared official-reference controls. The parent clears dependent selections when scope changes.
export function ReferenceSelect({ kind, label, value, onChange, countryCodes, cityId, multiple = false, disabled = false, required = false, error, onOptions }:
  { kind: ReferenceKind; label: string; value: string | string[]; onChange: (values: string[], options: Reference[]) => void; countryCodes?: string[]; cityId?: string; multiple?: boolean; disabled?: boolean; required?: boolean; error?: string; onOptions: (options: Reference[]) => void }) {
  const id = useId(); const [attempt, retry] = useState(0);
  const [search, setSearch] = useState("");
  const scope = kind === "cities" && countryCodes ? [...countryCodes].sort().join(",") : kind === "attractions" ? cityId ?? "" : "all";
  const key = `${kind}:${scope}:${attempt}`;
  const [state, setState] = useState<{ key: string; options: Reference[]; error: string }>({ key: "", options: [], error: "" });
  useEffect(() => {
    const controller = new AbortController();
    const load = kind === "cities" && scope !== "all" ? Promise.all(scope ? scope.split(",").map((countryCode) => references(kind, { countryCode }, controller.signal)) : []).then((rows) => rows.flat()) : kind === "attractions" && !scope ? Promise.resolve([]) : references(kind, kind === "attractions" ? { cityId: scope } : {}, controller.signal);
    load.then((options) => { if (!controller.signal.aborted) { setState({ key, options, error: "" }); onOptions(options); } }).catch((failure) => { if (!controller.signal.aborted) { setState({ key, options: [], error: errorMessage(failure) }); onOptions([]); } });
    return () => controller.abort();
  }, [kind, key, scope, onOptions]);
  const pending = state.key !== key, options = pending ? [] : state.options, selected = Array.isArray(value) ? value : [value];
  const visible = kind === "airports" ? options.filter(o => selected.includes(o.id) || o.name.toLowerCase().includes(search.trim().toLowerCase())) : options;
  return <div className="field">{kind === "airports" && <input type="search" aria-label="Filter airport choices" placeholder="Search by IATA, airport, city or zone" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled || pending} />}<label htmlFor={id}>{label}</label><select id={id} multiple={multiple} required={required} aria-invalid={!!error} value={multiple ? selected : selected[0] ?? ""} disabled={disabled || pending || !options.length} onChange={(event) => onChange([...event.target.selectedOptions].map((o) => o.value), options)} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}>
    {!multiple && <option value="">Select {label.toLowerCase()}</option>}{visible.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
  </select><small id={`${id}-help`} role="status" className="muted">{pending ? `Loading ${label.toLowerCase()}…` : state.error || (!options.length ? `No ${label.toLowerCase()} available.` : multiple ? "Select one or more countries (Ctrl/Command on desktop)." : "Official reference data.")}</small>
  {error && <small id={`${id}-error`} className="field-error">{error}</small>}
  {kind === "airports" && options.length > 0 && visible.length === 0 && <small role="status">No airport matches your search.</small>}
  {!pending && (state.error || !options.length) && <Button type="button" variant="secondary" disabled={disabled} onClick={() => retry((n) => n + 1)}>Retry {label.toLowerCase()}</Button>}</div>;
}

type SingleProps = Omit<ComponentProps<typeof ReferenceSelect>, "kind" | "multiple" | "value" | "onChange"> & {
  value: string;
  onChange: (value: string, options: Reference[]) => void;
};
function SingleSelect({ kind, onChange, ...props }: SingleProps & { kind: ReferenceKind }) {
  return <ReferenceSelect {...props} kind={kind} onChange={(values, options) => onChange(values[0] ?? "", options)} />;
}
export function CountrySelect(props: SingleProps) { return <SingleSelect {...props} kind="countries" />; }
export function CitySelect(props: SingleProps) { return <SingleSelect {...props} kind="cities" />; }
export function AttractionSelect(props: SingleProps) { return <SingleSelect {...props} kind="attractions" />; }
export function AirportReferenceSelect(props: SingleProps) { return <SingleSelect {...props} kind="airports" />; }
