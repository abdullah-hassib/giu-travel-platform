"use client";

import { useEffect, useId, useState } from "react";
import { loadCurrencyCodes } from "@/lib/accounts/currencies";
import { errorMessage } from "@/lib/api/errors";
import { Button } from "../ui/button";

// H2 fallback/swap point: replace only this adapter when Kuwaity's shared selector lands.
export function CurrencySelect({ value, onChange, onOptions, disabled, error, context = "profile" }:
  { value: string; onChange: (code: string) => void; onOptions: (codes: string[]) => void; disabled?: boolean; error?: string; context?: "profile" | "amount" }) {
  const id = useId();
  const [state, setState] = useState<{ pending: boolean; codes: string[]; failure: string }>({ pending: true, codes: [], failure: "" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    loadCurrencyCodes(controller.signal).then((codes) => {
      if (!controller.signal.aborted) { setState({ pending: false, codes, failure: "" }); onOptions(codes); }
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) { setState({ pending: false, codes: [], failure: errorMessage(failure) }); onOptions([]); }
    });
    return () => controller.abort();
  }, [attempt, onOptions]);
  const unavailable = state.pending || !state.codes.length;
  return <div className="field">
    <label htmlFor={id}>{context === "profile" ? "Preferred currency" : "Currency"}</label>
    <select id={id} name={context === "profile" ? "preferredCurrency" : "currency"} value={value} disabled={disabled || unavailable} onChange={(event) => onChange(event.target.value)} aria-invalid={!!error} aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}>
      <option value="" disabled={!!value}>{context === "profile" ? "Not selected — keep unset" : "Select currency"}</option>
      {value && !state.codes.includes(value) && <option value={value}>{value} ({context === "profile" ? "saved preference" : "saved value"})</option>}
      {state.codes.map((code) => <option key={code} value={code}>{code}</option>)}
    </select>
    <small id={`${id}-help`} className="muted" role="status">{state.pending ? "Loading supported currencies…" : state.failure || (!state.codes.length ? context === "profile" ? "No currencies are available. You can still update your name and phone." : "No official currencies are available. Retry before saving an amount." : context === "profile" ? "Options come from the official currency service. An existing preference cannot be cleared." : "Amounts use the selected currency’s decimal precision; JPY has no decimal places.")}</small>
    {error && <small id={`${id}-error`} className="field-error">{error}</small>}
    {(state.failure || (!state.pending && !state.codes.length)) && <Button variant="secondary" type="button" disabled={disabled} onClick={() => { setState({ pending: true, codes: [], failure: "" }); setAttempt((count) => count + 1); }}>Retry currencies</Button>}
  </div>;
}
