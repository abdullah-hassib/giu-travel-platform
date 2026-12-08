"use client";
import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { parseItinerary, parseItineraryPage, type Itinerary } from "@/lib/itineraries/contracts";
import { useResource } from "@/lib/itineraries/use-resource";
import { Button, LinkButton } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { Pagination } from "../ui/pagination";
import { Alert, PageState } from "../ui/status";
import { ItineraryForm } from "./forms";

export function MyItineraries() {
  const { user } = useAuth(); return user ? <List key={user.id} ownerId={user.id} /> : null;
}
function List({ ownerId }: { ownerId: string }) {
  const router = useRouter(); const [page, setPage] = useState(1);
  const parse = useCallback((v: unknown) => parseItineraryPage(v, ownerId), [ownerId]);
  const resource = useResource(`/itineraries?page=${page}`, parse);
  const [target, setTarget] = useState<Itinerary | null>(null), [pending, setPending] = useState(false), [error, setError] = useState(""), [blocked, setBlocked] = useState(false);
  const locked = useRef(false);
  async function create(body: Record<string, unknown>) {
    if (locked.current || blocked || resource.loading || resource.error) return;
    locked.current = true; setPending(true); setError("");
    try {
      const value = parseItinerary(await api.request<unknown>("/itineraries", { method: "POST", json: body }), ownerId);
      if (value.visibility !== "private") throw new Error("The service did not create a private itinerary.");
      setBlocked(true); router.push(`/my/itineraries/${value.id}`);
    } catch (failure) { setBlocked(true); setError(`${errorMessage(failure)} Refresh your list before retrying an uncertain creation.`); throw failure; }
    finally { locked.current = false; setPending(false); }
  }
  async function remove() {
    if (!target || locked.current) return; locked.current = true; setPending(true); setError("");
    try { await api.request<void>(`/itineraries/${target.id}`, { method: "DELETE" }); setTarget(null); resource.refresh(); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { locked.current = false; setPending(false); }
  }
  return <div className="itinerary-page"><header><p className="eyebrow">Your next journey</p><h1>My itineraries</h1><p className="lead">Plan your days, activities and budget in one private workspace.</p></header>
    {error && !target && <Alert tone="error">{error}</Alert>}
    <details className="itinerary-panel"><summary>Create an itinerary</summary><ItineraryForm formId="create-itinerary" inline pending={pending || blocked || resource.loading || !!resource.error} save={create} /></details>
    {resource.loading || resource.error ? <PageState loading={resource.loading} title={resource.loading ? "Loading itineraries…" : "Itineraries unavailable"} description={resource.error || undefined} action={resource.error ? <Button onClick={resource.refresh}>Try again</Button> : undefined} /> : !resource.value?.data.length ? <PageState title="No itineraries yet" description="Create your first itinerary above, or check another page." /> : <ul className="itinerary-list">{resource.value.data.map((value) => <li className="itinerary-panel" key={value.id}><h2>{value.title}</h2><p>{value.startDate} · {value.days.length} days · {value.countryCodes.join(", ")} · {value.visibility}</p><div className="actions"><LinkButton href={`/my/itineraries/${value.id}`}>Open editor</LinkButton><Button variant="danger" onClick={() => { setError(""); setTarget(value); }}>Delete itinerary</Button></div></li>)}</ul>}
    {resource.value && <Pagination meta={resource.value.meta} pending={pending} onPageChange={setPage} />}<Button variant="quiet" disabled={pending || resource.loading} onClick={() => { setBlocked(false); setError(""); resource.refresh(); }}>Refresh itineraries</Button>
    <ConfirmDialog open={!!target} title="Delete itinerary?" confirmLabel="Delete itinerary" pending={pending} onCancel={() => setTarget(null)} onConfirm={() => void remove()}><p>Delete {target?.title} and all its days, activities, photos and costs? This cannot be undone.</p>{error && <Alert tone="error">{error}</Alert>}</ConfirmDialog>
  </div>;
}
