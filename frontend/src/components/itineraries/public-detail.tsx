"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { loginUrl } from "@/lib/auth/routes";
import { CATEGORY_LABELS, SUMMARY_CATEGORIES, parseItinerary, parsePublicItinerary } from "@/lib/itineraries/contracts";
import { publicPath } from "@/lib/itineraries/public-search";
import { useResource } from "@/lib/itineraries/use-resource";
import { money } from "@/lib/itineraries/money";
import { Button, LinkButton } from "../ui/button";
import { Alert, PageState } from "../ui/status";
import { ItineraryImage } from "./images";
import { CityGroups, DayHeading } from "./presentation";
import { NativeTotals } from "./summary";
import { ReportButton } from "../community/report-button"; // MK, GEN-09

export function PublicDetail({ id }: { id: string }) {
  const auth = useAuth(), router = useRouter();
  const parse = useCallback((v: unknown) => { const trip = parsePublicItinerary(v); if (trip.id !== id) throw new Error("The service returned a different public itinerary."); return trip; }, [id]);
  const sourcePath = `/itineraries/public/${id}`, resource = useResource(sourcePath, parse, "public", true);
  const [pending, setPending] = useState(false), [error, setError] = useState(""), [copied, setCopied] = useState(false), [manualLink, setManualLink] = useState("");
  const [uncertain, setUncertain] = useState(false), [complete, setComplete] = useState(false), locked = useRef(false);
  const identity = auth.status === "authenticated" ? `${auth.user.id}:${auth.user.mustChangePassword}:${auth.user.roles.join(",")}` : "";
  const currentIdentity = useRef(identity);
  useEffect(() => { currentIdentity.current = identity; return () => { currentIdentity.current = ""; }; }, [identity]);
  const eligible = auth.status === "authenticated" && !auth.user.mustChangePassword && auth.user.roles.includes("traveler");
  async function copy() {
    if (locked.current) return; locked.current = true; setPending(true); setError(""); setCopied(false); setManualLink("");
    try {
      await api.request<unknown>(sourcePath, { access: "public" }).then(parse);
      const url = `${window.location.origin}${publicPath(id)}`;
      try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setManualLink(url); }
    } catch (failure) { setError(errorMessage(failure)); resource.refresh(); }
    finally { locked.current = false; setPending(false); }
  }
  async function clone() {
    if (locked.current || complete || uncertain) return;
    if (auth.status === "guest") { router.push(loginUrl(publicPath(id))); return; }
    if (!eligible || auth.status !== "authenticated") return;
    const actor = auth.user.id, token = identity; let submitted = false;
    locked.current = true; setPending(true); setError("");
    try {
      const original = parse(await api.request<unknown>(sourcePath, { access: "public" }));
      if (currentIdentity.current !== token) throw new Error("Your session changed. Review your account before cloning.");
      submitted = true;
      const trip = parseItinerary(await api.request<unknown>(`/itineraries/${id}/clone`, { method: "POST" }), actor);
      if (trip.id === id || trip.visibility !== "private" || trip.clonedFrom?.itineraryId !== id || trip.clonedFrom.authorId !== original.author.id) throw new Error("The service did not return an independent attributed private copy. Check My itineraries before retrying.");
      if (currentIdentity.current !== token) throw new Error("Your session changed. Check My itineraries before continuing.");
      setComplete(true); router.push(`/my/itineraries/${trip.id}`);
    } catch (failure) { setError(errorMessage(failure)); setUncertain(submitted && (!(failure instanceof ApiError) || failure.status === 0 || failure.status >= 500)); resource.refresh(); }
    finally { locked.current = false; setPending(false); }
  }
  if (!resource.value) return <div className="container itinerary-public"><PageState loading={resource.loading} title={resource.loading ? "Loading public itinerary…" : "Public itinerary unavailable"} description={resource.error || undefined} action={!resource.loading ? <><Button onClick={resource.refresh}>Try again</Button><LinkButton href="/itineraries" variant="secondary">Explore itineraries</LinkButton></> : undefined} />{error && <Alert tone="error">{error}</Alert>}</div>;
  const trip = resource.value;
  return <div className="container itinerary-public itinerary-page"><header><p className="eyebrow">A shared journey</p><h1>{trip.title}</h1><p className="lead">By {trip.author.name} · {trip.days.length} days · starts {trip.startDate}</p><p>Countries: {trip.countryCodes.join(", ")}</p>
    {trip.clonedFrom && <p className="muted">Originally copied from a journey by {trip.clonedFrom.authorName}.</p>}
    <div className="actions"><Button onClick={() => void copy()} disabled={pending}>Copy share link</Button><Button variant="secondary" onClick={() => void clone()} disabled={pending || complete || uncertain || auth.status === "loading" || auth.status === "error" || (auth.status === "authenticated" && !eligible)}>{auth.status === "guest" ? "Sign in to clone" : "Clone privately"}</Button><Button variant="quiet" disabled={pending} onClick={resource.refresh}>Refresh public itinerary</Button><LinkButton href="/itineraries" variant="quiet">Explore itineraries</LinkButton>{!(auth.status === "authenticated" && auth.user.id === trip.author.id) && <ReportButton targetType="itinerary" targetId={trip.id} what="itinerary" />}</div>
    {copied && <Alert tone="success">Share link copied.</Alert>}{manualLink && <label className="field">Copy this public link<input readOnly value={manualLink} onFocus={(e) => e.target.select()} /></label>}
    {error && <Alert tone="error">{error}</Alert>}{uncertain && <Alert>The clone result was not confirmed. Check <LinkButton href="/my/itineraries" variant="quiet">My itineraries</LinkButton> before trying another copy.</Alert>}
    {auth.status === "authenticated" && !eligible && <Alert>{auth.user.mustChangePassword ? "Complete your required password change before cloning." : "Cloning requires a traveler account."}</Alert>}
    {auth.status === "error" && <Alert tone="error">Your session could not be checked. Sign in again before cloning.</Alert>}
  </header><CityGroups groups={trip.cityGroups} />
    {trip.days.map((day) => <section className="itinerary-panel itinerary-day" key={day.id} aria-label={`Day ${day.dayNumber}`}><DayHeading day={day} />
      <h4>Activities</h4>{!day.activities.length && <p>No activities planned.</p>}{day.activities.map((a) => <article className="itinerary-entry" key={a.id} aria-label={a.name}><h4>{a.name}</h4><p>{a.description}</p>{a.time && <p>{a.time} (local time)</p>}{a.cost && <p>{money(a.cost.amountMinor, a.cost.currency)}</p>}<div className="itinerary-photos">{a.images.map((img, i) => <figure key={img.id}><ItineraryImage access="public" url={img.url} alt={`${a.name} photo ${i + 1}`} /></figure>)}</div></article>)}
      <h4>Daily budget entries</h4>{day.budgets.map((b) => <p key={b.id}>{CATEGORY_LABELS[b.category]} · {money(b.amountMinor, b.currency)}</p>)}{!day.budgets.length && <p>No daily budget entries.</p>}
      <h4>Intercity transport</h4>{day.transportCosts.map((t) => <p key={t.id}>{t.mode} · {t.fromCityId} → {t.toCityId} · {money(t.amountMinor, t.currency)}</p>)}{!day.transportCosts.length && <p>No intercity transport costs.</p>}
    </section>)}
    <section className="itinerary-panel"><h2>Original-currency budget</h2><NativeTotals totals={trip.budgetSummary.totalByCurrency} /><details><summary>Category and day breakdown</summary>{SUMMARY_CATEGORIES.map((c) => <section key={c}><h4>{CATEGORY_LABELS[c]}</h4><NativeTotals totals={trip.budgetSummary.byCategory[c]} /></section>)}{trip.budgetSummary.byDay.map((d) => <section key={d.dayId}><h4>Day {d.dayNumber} · {d.date}</h4><NativeTotals totals={d.totalByCurrency} /></section>)}</details></section>
  </div>;
}
