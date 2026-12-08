"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import isLength from "validator/lib/isLength";
import { errorMessage } from "@/lib/api/errors";
import { calendarDate, CATEGORIES, CATEGORY_LABELS, type Activity, type Budget, type Cost, type Day, type Itinerary, type Transport } from "@/lib/itineraries/contracts";
import { minorUnits, moneyInput } from "@/lib/itineraries/money";
import type { Reference } from "@/lib/itineraries/references";
import { CurrencySelect } from "../accounts/currency-select";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";
import { ReferenceSelect } from "./reference-select";

export interface FormProps { formId: string; pending: boolean; save: (body: Record<string, unknown>) => Promise<void> }
function Frame({ id, error, submit, children }: { id: string; error: string; submit: (data: FormData) => Promise<void>; children: ReactNode }) {
  async function onSubmit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); await submit(new FormData(event.currentTarget)); }
  return <form id={id} className="form-stack" onSubmit={(event) => void onSubmit(event)} noValidate>{error && <Alert tone="error">{error}</Alert>}{children}</form>;
}
export function ItineraryForm({ formId, pending, save, value, inline = false }: FormProps & { value?: Itinerary; inline?: boolean }) {
  const [countries, setCountries] = useState(value?.countryCodes ?? []), [options, setOptions] = useState<Reference[]>([]), [error, setError] = useState("");
  async function submit(data: FormData) {
    if (pending) return;
    const title = String(data.get("title") ?? "").trim(), startDate = String(data.get("startDate") ?? "");
    if (!isLength(title, { min: 1, max: 100 }) || !calendarDate(startDate) || !countries.length || countries.some((c) => !options.some((o) => o.id === c))) { setError("Enter a title of 1–100 characters, a valid start date and at least one available official country."); return; }
    const body = value ? { ...(title !== value.title && { title }), ...(startDate !== value.startDate && { startDate }), ...(JSON.stringify([...countries].sort()) !== JSON.stringify([...value.countryCodes].sort()) && { countryCodes: countries }), ...(data.get("visibility") !== value.visibility && { visibility: data.get("visibility") }) } : { title, startDate, countryCodes: countries };
    setError(""); try { await save(body); } catch (failure) { setError(errorMessage(failure)); }
  }
  return <Frame id={formId} error={error} submit={submit}>
    <FormField label="Itinerary title" name="title" defaultValue={value?.title} required disabled={pending} />
    <ReferenceSelect kind="countries" label="Countries" multiple value={countries} onChange={setCountries} onOptions={setOptions} disabled={pending} />
    <FormField label="Start date" name="startDate" type="date" defaultValue={value?.startDate} required disabled={pending} />
    {value ? <div className="field"><label htmlFor={`${formId}-visibility`}>Visibility</label><select id={`${formId}-visibility`} name="visibility" defaultValue={value.visibility} disabled={pending}><option value="private">Private — only you</option><option value="public">Public — anyone can view</option></select><small className="muted">Publishing exposes this itinerary, its activities, photos and budgets to other people.</small></div> : <p className="muted">New itineraries are private. You can change visibility in the editor.</p>}
    {inline && <Button type="submit" pending={pending}>Create itinerary</Button>}
  </Frame>;
}
export function DayForm({ formId, pending, save, countryCodes, value }: FormProps & { countryCodes: string[]; value?: Day }) {
  const [city, setCity] = useState(value?.cityId ?? ""), [options, setOptions] = useState<Reference[]>([]), [error, setError] = useState("");
  return <Frame id={formId} error={error} submit={async (data) => {
    if (pending) return;
    if (!options.some((o) => o.id === city)) { setError("Select an official city in this itinerary’s countries."); return; }
    setError(""); try { await save({ cityId: city, notes: String(data.get("notes") ?? "") || null }); } catch (failure) { setError(errorMessage(failure)); }
  }}><ReferenceSelect kind="cities" label="City" countryCodes={countryCodes} value={city} onChange={(values) => setCity(values[0] ?? "")} onOptions={setOptions} disabled={pending} />
    <FormField label="Day notes" name="notes" defaultValue={value?.notes} disabled={pending} />
  </Frame>;
}
function MoneyFields({ value, pending, currency, setCurrency, setOptions }: { value?: Cost; pending: boolean; currency: string; setCurrency: (v: string) => void; setOptions: (v: string[]) => void }) {
  return <><CurrencySelect context="amount" value={currency} onChange={setCurrency} onOptions={setOptions} disabled={pending} /><FormField key={`${currency}:${value?.amountMinor ?? "new"}`} label="Amount" name="amount" inputMode="decimal" defaultValue={value && value.currency === currency ? moneyInput(value.amountMinor, currency) : ""} hint="Enter the original-currency amount. Zero is allowed." disabled={pending} /></>;
}
export function ActivityForm({ formId, pending, save, cityId, value }: FormProps & { cityId: string; value?: Activity }) {
  const [name, setName] = useState(value?.name ?? ""), [attraction, setAttraction] = useState(""), [options, setOptions] = useState<Reference[]>([]);
  const [priced, setPriced] = useState(!!value?.cost), [currency, setCurrency] = useState(value?.cost?.currency ?? ""), [codes, setCodes] = useState<string[]>([]), [error, setError] = useState("");
  return <Frame id={formId} error={error} submit={async (data) => {
    if (pending) return;
    const time = String(data.get("time") ?? "");
    try {
      if (!name.trim()) throw new Error("Enter an activity name.");
      if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error("Use a local time in HH:mm format.");
      setError(""); await save({ name: name.trim(), description: String(data.get("description") ?? "") || null, time: time || null, cost: priced ? { amountMinor: minorUnits(String(data.get("amount") ?? ""), currency, codes), currency } : null });
    } catch (failure) { setError(errorMessage(failure)); }
  }}>
    <ReferenceSelect kind="attractions" label="Official attraction (optional)" cityId={cityId} value={attraction} onOptions={setOptions} onChange={(values) => { const choice = values[0] ?? ""; setAttraction(choice); const selected = options.find((o) => o.id === choice); if (selected) setName(selected.name); }} disabled={pending} />
    <small className="muted">Selecting an attraction fills the editable name. You can also plan your own activity.</small>
    <FormField label="Activity name" name="name" value={name} onChange={(event) => setName(event.target.value)} required disabled={pending} />
    <FormField label="Description" name="description" defaultValue={value?.description} disabled={pending} />
    <FormField label="Local time (optional)" name="time" type="time" defaultValue={value?.time} disabled={pending} />
    <label className="itinerary-check"><input type="checkbox" checked={priced} onChange={(event) => setPriced(event.target.checked)} disabled={pending} />Include an activity cost</label>
    {priced && <MoneyFields value={value?.cost} pending={pending} currency={currency} setCurrency={setCurrency} setOptions={setCodes} />}
  </Frame>;
}
export function BudgetForm({ formId, pending, save, value }: FormProps & { value?: Budget }) {
  const [currency, setCurrency] = useState(value?.currency ?? ""), [codes, setCodes] = useState<string[]>([]), [error, setError] = useState("");
  return <Frame id={formId} error={error} submit={async (data) => {
    if (pending) return;
    try { const category = String(data.get("category")); if (!CATEGORIES.some((c) => c === category)) throw new Error("Select a valid category."); setError(""); await save({ category, amountMinor: minorUnits(String(data.get("amount") ?? ""), currency, codes), currency }); } catch (failure) { setError(errorMessage(failure)); }
  }}><div className="field"><label htmlFor={`${formId}-category`}>Category</label><select id={`${formId}-category`} name="category" defaultValue={value?.category ?? "food"} disabled={pending}>{CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}</select></div><MoneyFields value={value} pending={pending} currency={currency} setCurrency={setCurrency} setOptions={setCodes} /></Frame>;
}
export function TransportForm({ formId, pending, save, value, days, dayId }: FormProps & { value?: Transport; days: Day[]; dayId: string }) {
  const [from, setFrom] = useState(value?.fromCityId ?? ""), [to, setTo] = useState(value?.toCityId ?? ""), [fromOptions, setFromOptions] = useState<Reference[]>([]), [toOptions, setToOptions] = useState<Reference[]>([]);
  const [currency, setCurrency] = useState(value?.currency ?? ""), [codes, setCodes] = useState<string[]>([]), [error, setError] = useState("");
  return <Frame id={formId} error={error} submit={async (data) => {
    if (pending) return;
    try {
      const mode = String(data.get("mode") ?? "").trim(), selectedDay = String(data.get("dayId"));
      if (!mode || !days.some((d) => d.id === selectedDay) || !fromOptions.some((o) => o.id === from) || !toOptions.some((o) => o.id === to)) throw new Error("Choose an itinerary day, official origin/destination cities and a transport mode.");
      setError(""); await save({ dayId: selectedDay, fromCityId: from, toCityId: to, mode, amountMinor: minorUnits(String(data.get("amount") ?? ""), currency, codes), currency });
    } catch (failure) { setError(errorMessage(failure)); }
  }}><div className="field"><label htmlFor={`${formId}-day`}>Assigned day</label><select id={`${formId}-day`} name="dayId" defaultValue={value?.dayId ?? dayId} disabled={pending}>{days.map((d) => <option key={d.id} value={d.id}>Day {d.dayNumber} — {d.date}, {d.cityName}</option>)}</select></div>
    <ReferenceSelect kind="cities" label="From city" value={from} onChange={(v) => setFrom(v[0] ?? "")} onOptions={setFromOptions} disabled={pending} />
    <ReferenceSelect kind="cities" label="To city" value={to} onChange={(v) => setTo(v[0] ?? "")} onOptions={setToOptions} disabled={pending} />
    <FormField label="Transport mode" name="mode" defaultValue={value?.mode} disabled={pending} hint="For example train or bus; no mode is preselected." />
    <MoneyFields value={value} pending={pending} currency={currency} setCurrency={setCurrency} setOptions={setCodes} />
  </Frame>;
}
