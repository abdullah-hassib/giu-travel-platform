"use client";
import { useCallback, useId, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { CATEGORY_LABELS, parseItinerary, reordered, type Activity, type Budget, type Day, type Transport } from "@/lib/itineraries/contracts";
import { money } from "@/lib/itineraries/money";
import { useResource } from "@/lib/itineraries/use-resource";
import { Button, LinkButton } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { Alert, PageState } from "../ui/status";
import { ActivityForm, BudgetForm, DayForm, ItineraryForm, TransportForm } from "./forms";
import { PrivateImage, UploadForm } from "./images";
import { BudgetSummary, NativeTotals } from "./summary";

type Edit = { kind: "itinerary" } | { kind: "day"; value?: Day } | { kind: "activity"; day: Day; value?: Activity } | { kind: "budget"; day: Day; value?: Budget } | { kind: "transport"; day: Day; value?: Transport } | { kind: "image"; value: Activity };
export function ItineraryEditor({ id }: { id: string }) {
  const { user } = useAuth(); return user ? <Editor key={`${user.id}:${id}`} ownerId={user.id} id={id} /> : null;
}
function Editor({ ownerId, id }: { ownerId: string; id: string }) {
  const parse = useCallback((v: unknown) => { const result = parseItinerary(v, ownerId); if (result.id !== id) throw new Error("The service returned a different itinerary."); return result; }, [ownerId, id]);
  const resource = useResource(`/itineraries/${id}`, parse);
  const [edit, setEdit] = useState<Edit | null>(null), [deletion, setDeletion] = useState<{ path: string; label: string; description: string } | null>(null);
  const [pending, setPending] = useState(false), [blocked, setBlocked] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const locked = useRef(false), formId = useId();
  async function write(path: string, method: "POST" | "PATCH" | "DELETE", body?: Record<string, unknown> | FormData) {
    if (locked.current || blocked) throw new Error("Refresh the current itinerary before continuing.");
    locked.current = true; setPending(true); setError(""); setNotice("");
    try {
      const result = await api.request<unknown>(path, { method, ...(body instanceof FormData ? { body } : body ? { json: body } : {}) });
      parse(result); // Every H5 child mutation returns the updated owned parent.
      setEdit(null); setDeletion(null); setNotice("Changes saved. The itinerary has been refreshed."); resource.refresh();
    } catch (failure) {
      setError(errorMessage(failure));
      if (!(failure instanceof ApiError) || ![400, 413].includes(failure.status)) { setBlocked(true); setEdit(null); setDeletion(null); }
      throw failure;
    } finally { locked.current = false; setPending(false); }
  }
  function reload() { setEdit(null); setDeletion(null); setBlocked(false); setError(""); setNotice(""); resource.refresh(); }
  if (!resource.value) return <PageState loading={resource.loading} title={resource.loading ? "Loading your itinerary…" : "Itinerary unavailable"} description={resource.error || undefined} action={!resource.loading ? <><Button onClick={reload}>Try again</Button><LinkButton href="/my/itineraries" variant="secondary">My itineraries</LinkButton></> : undefined} />;
  const value = resource.value, disabled = pending || blocked;
  const base = `/itineraries/${value.id}`;
  const formProps = { formId, pending };
  function remove(path: string, label: string, description = "This cannot be undone.") { setError(""); setDeletion({ path, label, description }); }
  let form = null, title = "Edit itinerary";
  if (edit?.kind === "itinerary") form = <ItineraryForm {...formProps} value={value} save={(body) => write(base, "PATCH", body)} />;
  if (edit?.kind === "day") { title = edit.value ? "Edit day" : "Add day"; form = <DayForm {...formProps} countryCodes={value.countryCodes} value={edit.value} save={(body) => write(`${base}/days${edit.value ? `/${edit.value.id}` : ""}`, edit.value ? "PATCH" : "POST", body)} />; }
  if (edit?.kind === "activity") { title = edit.value ? "Edit activity" : "Add activity"; form = <ActivityForm {...formProps} cityId={edit.day.cityId} value={edit.value} save={(body) => write(edit.value ? `/activities/${edit.value.id}` : `${base}/days/${edit.day.id}/activities`, edit.value ? "PATCH" : "POST", body)} />; }
  if (edit?.kind === "budget") { title = edit.value ? "Edit budget entry" : "Add budget entry"; form = <BudgetForm {...formProps} value={edit.value} save={(body) => write(edit.value ? `/budgets/${edit.value.id}` : `${base}/days/${edit.day.id}/budgets`, edit.value ? "PATCH" : "POST", body)} />; }
  if (edit?.kind === "transport") { title = edit.value ? "Edit transport cost" : "Add transport cost"; form = <TransportForm {...formProps} days={value.days} dayId={edit.day.id} value={edit.value} save={(body) => write(edit.value ? `/transport-costs/${edit.value.id}` : `${base}/transport-costs`, edit.value ? "PATCH" : "POST", body)} />; }
  if (edit?.kind === "image") { title = "Upload activity image"; form = <UploadForm {...formProps} count={edit.value.images.length} save={(body) => write(`/activities/${edit.value.id}/images`, "POST", body)} />; }
  return <div className="itinerary-page"><header><p className="eyebrow">Your journey, day by day</p><h1>{value.title}</h1><p className="lead">{value.startDate} · Countries: {value.countryCodes.join(", ")} · {value.visibility}</p><div className="actions"><Button disabled={disabled} onClick={() => setEdit({ kind: "itinerary" })}>Edit itinerary</Button><Button variant="secondary" disabled={pending} onClick={reload}>Refresh itinerary</Button><LinkButton href="/my/itineraries" variant="quiet">My itineraries</LinkButton></div></header>
    {notice && <Alert tone="success">{notice}</Alert>}{error && <Alert tone="error">{error}{blocked && <p>Editing is paused because the current state is uncertain or changed. Refresh the itinerary before continuing.</p>}</Alert>}
    <section className="itinerary-panel"><h2>Consecutive city groups</h2>{value.cityGroups.length ? value.cityGroups.map((group) => <div className="itinerary-group" key={`${group.cityId}:${group.firstDayNumber}`}><h3>{group.cityName}</h3><p>From day {group.firstDayNumber} · {group.dayCount} days · {group.startDate} to {group.endDate}</p><NativeTotals totals={group.budgetTotals} /></div>) : <p>No days yet. Add your first city below.</p>}</section>
    <section aria-labelledby="days-title"><div className="itinerary-section-heading"><h2 id="days-title">Days ({value.days.length}/60)</h2><Button disabled={disabled || value.days.length >= 60} onClick={() => setEdit({ kind: "day" })}>Add day</Button></div>
      {value.days.length >= 60 && <p role="status">The sixty-day limit has been reached.</p>}
      {value.days.map((day, index) => <section className="itinerary-day itinerary-panel" key={day.id} aria-label={`Day ${day.dayNumber}`}><header><h3>Day {day.dayNumber} · {day.cityName}</h3><p><time dateTime={day.date}>{day.date}</time></p><p>{day.notes}</p><div className="actions">
        <Button variant="secondary" disabled={disabled || index === 0} aria-label={`Move day ${day.dayNumber} up`} onClick={() => void write(`${base}/days/reorder`, "PATCH", { dayIds: reordered(value.days.map((d) => d.id), day.id, -1) }).catch(() => undefined)}>Move up</Button>
        <Button variant="secondary" disabled={disabled || index === value.days.length - 1} aria-label={`Move day ${day.dayNumber} down`} onClick={() => void write(`${base}/days/reorder`, "PATCH", { dayIds: reordered(value.days.map((d) => d.id), day.id, 1) }).catch(() => undefined)}>Move down</Button>
        <Button variant="quiet" disabled={disabled} onClick={() => setEdit({ kind: "day", value: day })}>Edit day</Button><Button variant="danger" disabled={disabled} onClick={() => remove(`${base}/days/${day.id}`, "day", "All activities, photos, budget entries and transport costs assigned to this day will also be removed. Remaining dates and groups will be recalculated.")}>Delete day</Button>
      </div></header>
        <section className="itinerary-subsection"><div className="itinerary-section-heading"><h4>Activities</h4><Button variant="secondary" disabled={disabled} onClick={() => setEdit({ kind: "activity", day })}>Add activity</Button></div>{!day.activities.length && <p className="muted">No activities planned.</p>}
          {day.activities.map((activity) => <article className="itinerary-entry" key={activity.id} aria-label={activity.name}><h4>{activity.name}</h4><p>{activity.description}</p>{activity.time && <p>{activity.time} (local time)</p>}{activity.cost && <p>{money(activity.cost.amountMinor, activity.cost.currency)}</p>}<div className="actions"><Button variant="quiet" disabled={disabled} onClick={() => setEdit({ kind: "activity", day, value: activity })}>Edit activity</Button><Button variant="danger" disabled={disabled} onClick={() => remove(`/activities/${activity.id}`, "activity", "Its photos and activity cost will also be removed.")}>Delete activity</Button><Button variant="secondary" disabled={disabled || activity.images.length >= 5} onClick={() => setEdit({ kind: "image", value: activity })}>Upload image</Button></div><p className="muted">{activity.images.length}/5 photos</p>
            <div className="itinerary-photos">{activity.images.map((image, i) => <figure key={image.id}><PrivateImage url={image.url} alt={`${activity.name} photo ${i + 1}`} /><figcaption><Button variant="danger" disabled={disabled} onClick={() => remove(`/activities/${activity.id}/images/${image.id}`, "photo")}>Delete photo</Button></figcaption></figure>)}</div>
          </article>)}
        </section>
        <section className="itinerary-subsection"><div className="itinerary-section-heading"><h4>Daily budget entries</h4><Button variant="secondary" disabled={disabled} onClick={() => setEdit({ kind: "budget", day })}>Add budget entry</Button></div>{!day.budgets.length && <p className="muted">No daily budget entries.</p>}{day.budgets.map((budget) => <div className="itinerary-entry" key={budget.id}><strong>{CATEGORY_LABELS[budget.category]} · {money(budget.amountMinor, budget.currency)}</strong><div className="actions"><Button variant="quiet" disabled={disabled} onClick={() => setEdit({ kind: "budget", day, value: budget })}>Edit budget</Button><Button variant="danger" disabled={disabled} onClick={() => remove(`/budgets/${budget.id}`, "budget entry")}>Delete budget</Button></div></div>)}</section>
        <section className="itinerary-subsection"><div className="itinerary-section-heading"><h4>Intercity transport</h4><Button variant="secondary" disabled={disabled} onClick={() => setEdit({ kind: "transport", day })}>Add transport cost</Button></div>{!day.transportCosts.length && <p className="muted">No intercity transport costs.</p>}{day.transportCosts.map((transport) => <div className="itinerary-entry" key={transport.id}><strong>{transport.mode} · {transport.fromCityId} → {transport.toCityId}</strong><p>{money(transport.amountMinor, transport.currency)}</p><div className="actions"><Button variant="quiet" disabled={disabled} onClick={() => setEdit({ kind: "transport", day, value: transport })}>Edit transport</Button><Button variant="danger" disabled={disabled} onClick={() => remove(`/transport-costs/${transport.id}`, "transport cost")}>Delete transport</Button></div></div>)}</section>
      </section>)}
    </section>
    <BudgetSummary itinerary={value} />
    <ConfirmDialog open={!!edit} title={title} confirmLabel={edit?.kind === "image" ? "Upload image" : "Save changes"} pending={pending} onCancel={() => setEdit(null)} onConfirm={() => { const form = document.getElementById(formId); if (form instanceof HTMLFormElement) form.requestSubmit(); }}>
      {edit && <div key={`${title}:${value.revision}`}>{form}</div>}
    </ConfirmDialog>
    <ConfirmDialog open={!!deletion} title={`Delete ${deletion?.label ?? "item"}?`} confirmLabel="Confirm deletion" pending={pending} onCancel={() => setDeletion(null)} onConfirm={() => { if (deletion) void write(deletion.path, "DELETE").catch(() => undefined); }}><p>{deletion?.description}</p>{error && <Alert tone="error">{error}</Alert>}</ConfirmDialog>
  </div>;
}
