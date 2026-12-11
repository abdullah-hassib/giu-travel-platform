"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { CATEGORY_LABELS, SUMMARY_CATEGORIES, parseSummary, summaryMatches, type Itinerary, type Summary, type Totals } from "@/lib/itineraries/contracts";
import { money } from "@/lib/itineraries/money";
import { Button } from "../ui/button";
import { Alert } from "../ui/status";

export function NativeTotals({ totals }: { totals: Totals }) {
  return Object.keys(totals).length ? <ul className="itinerary-totals">{Object.entries(totals).map(([code, amount]) => <li key={code}>{money(amount, code)}</li>)}</ul> : <p className="muted">No costs recorded.</p>;
}
export function BudgetSummary({ itinerary }: { itinerary: Itinerary }) {
  const { user } = useAuth(); const preferred = user?.preferredCurrency;
  const [attempt, retry] = useState(0);
  const key = `${itinerary.id}:${itinerary.revision}:${preferred}:${attempt}`;
  const [state, setState] = useState<{ key: string; value: Summary | null; error: string }>({ key: "", value: null, error: "" });
  const parse = useCallback((v: unknown) => {
    const value = parseSummary(v);
    if (!summaryMatches(value, itinerary)) throw new Error("The itinerary changed while loading its summary. Refresh the editor.");
    if (value.converted && value.converted.currency !== preferred) throw new Error("The preferred currency changed. Refresh your account and summary.");
    return value;
  }, [itinerary, preferred]);
  useEffect(() => {
    const controller = new AbortController();
    void api.request<unknown>(`/itineraries/${itinerary.id}/budget-summary`, { signal: controller.signal }).then(parse).then((value) => { if (!controller.signal.aborted) setState({ key, value, error: "" }); }).catch((failure) => { if (!controller.signal.aborted) setState({ key, value: null, error: failure instanceof ApiError && failure.status === 503 ? "Currency conversion is temporarily unavailable. Your original-currency totals remain available below." : errorMessage(failure) }); });
    return () => controller.abort();
  }, [itinerary.id, key, parse]);
  const current = state.key === key, converted = current ? state.value?.converted : undefined;
  return <section className="itinerary-panel" aria-labelledby="budget-summary-title"><h2 id="budget-summary-title">Budget summary</h2>
    {!current && <p role="status">Loading latest summary…</p>}{current && state.error && <Alert tone="error">{state.error}</Alert>}
    <h3>Original-currency totals</h3><NativeTotals totals={itinerary.budgetSummary.totalByCurrency} />
    <details><summary>Category and day breakdown</summary>{SUMMARY_CATEGORIES.map((category) => <div key={category}><h4>{CATEGORY_LABELS[category]}</h4><NativeTotals totals={itinerary.budgetSummary.byCategory[category]} /></div>)}
      {itinerary.budgetSummary.byDay.map((day) => <section key={day.dayId}><h4>Day {day.dayNumber} · {day.date}</h4><NativeTotals totals={day.totalByCurrency} />{SUMMARY_CATEGORIES.map((category) => <div key={category}><span>{CATEGORY_LABELS[category]}</span><NativeTotals totals={day.byCategory[category]} /></div>)}</section>)}
    </details>
    {!preferred && <p className="muted">Choose a preferred currency in <Link className="text-link" href="/account">your account</Link> to request converted totals.</p>}
    {preferred && current && !state.error && !converted && <Alert>The service returned original-currency totals only. Check your saved currency preference and refresh.</Alert>}
    {converted && <section aria-label="Converted budget"><h3>Converted total</h3><strong>{money(converted.totalMinor, converted.currency)}</strong><p>Currency: {converted.currency} · Source: {converted.source}</p><p>Rate date: {converted.rateDate} · Retrieved: {new Date(converted.fetchedAt).toUTCString()}</p><p>Stale: {converted.stale ? "Yes" : "No"} · Fallback: {converted.fallback ? "Yes" : "No"}</p>
      {(converted.stale || converted.fallback) && <Alert>These totals use an older or fallback rate snapshot. Original amounts are unchanged.</Alert>}
      <details><summary>Converted categories and days</summary><dl>{SUMMARY_CATEGORIES.map((c) => <div key={c}><dt>{CATEGORY_LABELS[c]}</dt><dd>{money(converted.byCategory[c], converted.currency)}</dd></div>)}</dl>{converted.byDay.map((d) => <section key={d.dayId}><h4>Day {d.dayNumber} · {d.date}: {money(d.totalMinor, converted.currency)}</h4><dl>{SUMMARY_CATEGORIES.map((c) => <div key={c}><dt>{CATEGORY_LABELS[c]}</dt><dd>{money(d.byCategory[c], converted.currency)}</dd></div>)}</dl></section>)}</details>
    </section>}
    <Button variant="secondary" disabled={!current} onClick={() => retry((n) => n + 1)}>Refresh budget summary</Button>
  </section>;
}
