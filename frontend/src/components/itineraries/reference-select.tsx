"use client";
import { useEffect, useId, useState } from "react";
import { references, type Reference, type ReferenceKind } from "@/lib/itineraries/references";
import { errorMessage } from "@/lib/api/errors";
import { Button } from "../ui/button";

// H5 swap point for Kuwaity's not-yet-delivered Country/City/AttractionSelect.
export function ReferenceSelect({ kind, label, value, onChange, countryCodes, cityId, multiple = false, disabled = false, onOptions }:
  { kind: ReferenceKind; label: string; value: string | string[]; onChange: (values: string[], options: Reference[]) => void; countryCodes?: string[]; cityId?: string; multiple?: boolean; disabled?: boolean; onOptions: (options: Reference[]) => void }) {
  const id = useId(); const [attempt, retry] = useState(0);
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
  return <div className="field"><label htmlFor={id}>{label}</label><select id={id} multiple={multiple} value={multiple ? selected : selected[0] ?? ""} disabled={disabled || pending || !options.length} onChange={(event) => onChange([...event.target.selectedOptions].map((o) => o.value), options)} aria-describedby={`${id}-help`}>
    {!multiple && <option value="">Select {label.toLowerCase()}</option>}{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
  </select><small id={`${id}-help`} role="status" className="muted">{pending ? `Loading ${label.toLowerCase()}…` : state.error || (!options.length ? `No ${label.toLowerCase()} available.` : multiple ? "Select one or more countries (Ctrl/Command on desktop)." : "Official reference data.")}</small>
  {!pending && (state.error || !options.length) && <Button type="button" variant="secondary" onClick={() => retry((n) => n + 1)}>Retry {label.toLowerCase()}</Button>}</div>;
}
