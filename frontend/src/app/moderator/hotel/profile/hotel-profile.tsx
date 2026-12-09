"use client";

import { useCallback, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert } from "@/components/ui/status";
import { ReferenceSelect } from "@/components/itineraries/reference-select";
import { ImageManager } from "@/components/community/image-manager";
import { AssignedHotel, ModeratorHeading } from "@/components/hotels/assigned-hotel";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import type { CancellationTier, Hotel } from "@/lib/hotels/contracts";
import styles from "../../../hotels/hotels.module.css";

export function HotelProfile() {
  return <AssignedHotel>{(hotel, refresh) => <Editors key={hotel.id} initial={hotel} reload={refresh} />}</AssignedHotel>;
}

function Editors({ initial, reload }: { initial: Hotel; reload: () => void }) {
  const [hotel, setHotel] = useState(initial);
  return <div className="admin-page">
    <ModeratorHeading title="Hotel profile" hotel={hotel}>What travelers see on your hotel page. Changes apply immediately.</ModeratorHeading>
    <ProfileForm hotel={hotel} onSaved={setHotel} onStale={reload} />
    <section className={styles.panel} aria-labelledby="photos-title">
      <h2 id="photos-title">Photos</h2>
      <p className="muted">The first photo is the cover in search results.</p>
      <ImageManager<Hotel> images={hotel.images} basePath={`/hotels/${hotel.id}`} label="Hotel" className={styles.photoGrid} onSaved={(updated) => setHotel(updated)} />
    </section>
    <PoliciesForm hotel={hotel} onSaved={setHotel} />
  </div>;
}

function ProfileForm({ hotel, onSaved, onStale }: { hotel: Hotel; onSaved: (hotel: Hotel) => void; onStale: () => void }) {
  const [countryCode, setCountryCode] = useState(hotel.countryCode);
  const [cityId, setCityId] = useState(hotel.cityId);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const ignore = useCallback(() => {}, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (key: string) => String(data.get(key) ?? "").trim();
    const amenities = [...new Set(text("amenities").split(/\n|,/).map((item) => item.trim()).filter(Boolean))];
    const starRating = Number(text("starRating"));
    const next: Record<string, string> = {};
    if (!text("name") || text("name").length > 120) next.name = "Enter a name of 1 to 120 characters.";
    if (!text("address") || text("address").length > 300) next.address = "Enter an address of 1 to 300 characters.";
    if (String(data.get("description") ?? "").length > 2000) next.description = "Keep the description to 2,000 characters.";
    if (!countryCode || !cityId) next.place = "Choose the official country and city.";
    if (amenities.length > 30 || amenities.some((item) => item.length > 50)) next.amenities = "Up to 30 amenities, 50 characters each.";
    setErrors(next); setFailure(""); setNotice("");
    if (Object.keys(next).length) return;
    setPending(true);
    try {
      onSaved(await api.request<Hotel>(`/hotels/${hotel.id}`, { method: "PATCH", json: {
        name: text("name"), description: String(data.get("description") ?? ""), address: text("address"),
        countryCode, cityId, starRating, amenities,
      } }));
      setNotice("Profile saved.");
    } catch (error) {
      if (error instanceof ApiError && error.status === 403) { setFailure("You can only edit the hotel assigned to you. Reloading your assignment…"); onStale(); }
      else setFailure(errorMessage(error));
    } finally { setPending(false); }
  }

  return <form className={styles.panel} onSubmit={submit} noValidate aria-labelledby="profile-title">
    <h2 id="profile-title">Details</h2>
    <FormField name="name" label="Hotel name" required maxLength={120} defaultValue={hotel.name} error={errors.name} />
    <div className="field"><label htmlFor="description">Description</label>
      <textarea id="description" name="description" className={styles.textarea} maxLength={2000} defaultValue={hotel.description ?? ""} rows={6} />
      {errors.description && <small className="field-error">{errors.description}</small>}</div>
    <FormField name="address" label="Street address" required maxLength={300} defaultValue={hotel.address} error={errors.address} />
    <div className={styles.inline}>
      <ReferenceSelect kind="countries" label="Country" value={countryCode} onOptions={ignore} onChange={([code]) => { setCountryCode(code ?? ""); setCityId(""); }} />
      {countryCode && <ReferenceSelect kind="cities" label="City" countryCodes={[countryCode]} value={cityId} onOptions={ignore} onChange={([id]) => setCityId(id ?? "")} />}
    </div>
    {errors.place && <small className="field-error" role="alert">{errors.place}</small>}
    <div className="field"><label htmlFor="starRating">Star class</label>
      <select id="starRating" name="starRating" defaultValue={hotel.starRating}>{[1, 2, 3, 4, 5].map((stars) => <option key={stars} value={stars}>{stars} star{stars > 1 ? "s" : ""}</option>)}</select></div>
    <div className="field"><label htmlFor="amenities">Amenities</label>
      <textarea id="amenities" name="amenities" className={styles.textarea} defaultValue={hotel.amenities.join("\n")} rows={5} aria-describedby="amenities-help" />
      <small id="amenities-help" className={errors.amenities ? "field-error" : "muted"}>{errors.amenities ?? "One per line, for example Wi-Fi or Rooftop pool."}</small></div>
    {failure && <Alert tone="error" title="Not saved">{failure}</Alert>}
    {notice && <Alert tone="success">{notice}</Alert>}
    <div><Button type="submit" pending={pending}>Save profile</Button></div>
  </form>;
}

interface TierRow { key: number; daysBefore: string; refundPercent: string }

/** HTL-09/HTL-10: check-in/out times and cancellation tiers with unique day thresholds. */
function PoliciesForm({ hotel, onSaved }: { hotel: Hotel; onSaved: (hotel: Hotel) => void }) {
  const [checkInTime, setCheckIn] = useState(hotel.checkInTime);
  const [checkOutTime, setCheckOut] = useState(hotel.checkOutTime);
  const [tiers, setTiers] = useState<TierRow[]>(() => hotel.cancellationTiers.map((tier, index) => ({ key: index, daysBefore: String(tier.daysBefore), refundPercent: String(tier.refundPercent) })));
  const [next, setNext] = useState(hotel.cancellationTiers.length);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);
  const change = (key: number, field: "daysBefore" | "refundPercent", value: string) => setTiers((rows) => rows.map((row) => row.key === key ? { ...row, [field]: value } : row));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(""); setNotice("");
    const parsed: CancellationTier[] = tiers.map((row) => ({ daysBefore: Number(row.daysBefore), refundPercent: Number(row.refundPercent) }));
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(checkInTime) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(checkOutTime)) return setError("Enter times as HH:mm.");
    if (tiers.some((row) => row.daysBefore === "" || row.refundPercent === "")) return setError("Fill in every tier or remove the empty ones.");
    if (parsed.some((tier) => !Number.isInteger(tier.daysBefore) || tier.daysBefore < 0 || tier.daysBefore > 3650)) return setError("Days before check-in must be whole numbers from 0 to 3650.");
    if (parsed.some((tier) => !(tier.refundPercent >= 0 && tier.refundPercent <= 100))) return setError("Refunds must be between 0% and 100%.");
    if (new Set(parsed.map((tier) => tier.daysBefore)).size !== parsed.length) return setError("Each tier needs a different number of days.");
    setPending(true);
    try {
      const updated = await api.request<Hotel>(`/hotels/${hotel.id}/policies`, { method: "PUT", json: { checkInTime, checkOutTime, cancellationTiers: parsed } });
      onSaved(updated);
      setTiers(updated.cancellationTiers.map((tier, index) => ({ key: index, daysBefore: String(tier.daysBefore), refundPercent: String(tier.refundPercent) })));
      setNext(updated.cancellationTiers.length);
      setNotice("Policies saved. Existing reservations keep the policies they were booked under.");
    } catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }

  return <form className={styles.panel} onSubmit={submit} noValidate aria-labelledby="policies-title">
    <h2 id="policies-title">Policies</h2>
    <div className={styles.inline}>
      <FormField label="Check-in from" type="time" value={checkInTime} onChange={(event) => setCheckIn(event.target.value)} />
      <FormField label="Check-out by" type="time" value={checkOutTime} onChange={(event) => setCheckOut(event.target.value)} />
    </div>
    <fieldset className={styles.roomFields}>
      <legend>Cancellation tiers</legend>
      <p className="muted">A guest who cancels gets the refund of the tier with the highest “days before” that still applies. With no matching tier, there is no refund.</p>
      {tiers.map((row, index) => <div key={row.key} className={styles.inline}>
        <FormField label={`Tier ${index + 1}: days before check-in`} type="number" min={0} max={3650} value={row.daysBefore} onChange={(event) => change(row.key, "daysBefore", event.target.value)} />
        <FormField label={`Tier ${index + 1}: refund %`} type="number" min={0} max={100} value={row.refundPercent} onChange={(event) => change(row.key, "refundPercent", event.target.value)} />
        <div><Button type="button" variant="quiet" onClick={() => setTiers((rows) => rows.filter((item) => item.key !== row.key))} aria-label={`Remove tier ${index + 1}`}>Remove</Button></div>
      </div>)}
      <div><Button type="button" variant="secondary" disabled={tiers.length >= 20} onClick={() => { setTiers((rows) => [...rows, { key: next, daysBefore: "", refundPercent: "" }]); setNext(next + 1); }}>Add a tier</Button></div>
    </fieldset>
    {error && <Alert tone="error">{error}</Alert>}
    {notice && <Alert tone="success">{notice}</Alert>}
    <div><Button type="submit" pending={pending}>Save policies</Button></div>
  </form>;
}
