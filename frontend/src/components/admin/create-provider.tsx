"use client";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { isId } from "@/lib/admin/contracts";
import type { Reference } from "@/lib/itineraries/references";
import { CountrySelect, CitySelect } from "@/components/reference/reference-select";
import { Button, LinkButton } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";

export function CreateProvider() {
  const [kind, setKind] = useState<"hotel" | "airline">("hotel");
  const [country, setCountry] = useState(""), [city, setCity] = useState("");
  const [countries, setCountries] = useState<Reference[]>([]), [cities, setCities] = useState<Reference[]>([]);
  const [error, setError] = useState(""), [created, setCreated] = useState<{ id: string; name: string } | null>(null);
  const [pending, setPending] = useState(false), busy = useRef(false);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current) return;
    const form = event.currentTarget, data = new FormData(form);
    const name = String(data.get("name") ?? "").trim();
    setError(""); setCreated(null);
    if (!name || (kind === "airline" && name.length < 2)) { setError("Enter a valid provider name."); return; }
    if (kind === "hotel" && (!countries.some(r => r.id === country) || !cities.some(r => r.id === city))) { setError("Choose an official country and city."); return; }
    busy.current = true; setPending(true);
    try {
      let result: unknown;
      if (kind === "hotel") {
        result = await api.request("/hotels", { method: "POST", json: {
          name, address: String(data.get("address") ?? "").trim(), countryCode: country, cityId: city,
          starRating: Number(data.get("starRating")), description: String(data.get("description") ?? "").trim(),
          amenities: [...new Set(String(data.get("amenities") ?? "").split(",").map(a => a.trim()).filter(Boolean))],
        } });
      } else {
        const code = String(data.get("code") ?? "").trim().toUpperCase(), file = data.get("logo");
        if (file instanceof File && file.size) {
          if (!["image/jpeg", "image/png"].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error("Choose a JPG or PNG logo up to 5 MB.");
          const body = new FormData(); body.set("name", name); body.set("code", code); body.set("file", file);
          result = await api.request("/airlines", { method: "POST", body });
        } else throw new Error("Choose a JPG or PNG airline logo.");
      }
      if (!result || typeof result !== "object" || !("id" in result) || typeof result.id !== "string" || !isId(result.id) || !("name" in result) || typeof result.name !== "string") throw new Error("The response could not confirm creation. Check the provider before retrying.");
      setCreated({ id: result.id, name: result.name }); form.reset(); setCountry(""); setCity("");
    } catch (failure) { setError(errorMessage(failure)); }
    finally { busy.current = false; setPending(false); }
  }
  return <section className="admin-panel"><h2>Create provider profile</h2>
    <p>After creation, use the returned provider ID to assign its moderator. Moderators can then edit their own profiles and inventory.</p>
    {error && <Alert tone="error">{error}</Alert>}
    {created && <Alert tone="success" title="Provider created"><p>{created.name} · {created.id}</p><LinkButton href="/admin/moderators">Assign moderator</LinkButton></Alert>}
    <form key={kind} className="form-stack" aria-label="Create provider profile" onSubmit={submit}>
      <div className="field"><label htmlFor="create-provider-kind">Profile category</label><select id="create-provider-kind" disabled={pending} value={kind} onChange={e => { setKind(e.target.value === "airline" ? "airline" : "hotel"); setCountry(""); setCity(""); setError(""); setCreated(null); }}><option value="hotel">Hotel</option><option value="airline">Airline</option></select></div>
      <FormField label="New provider name" name="name" required minLength={kind === "airline" ? 2 : 1} maxLength={kind === "airline" ? 100 : 120} disabled={pending} />
      {kind === "hotel" ? <>
        <FormField label="Hotel address" name="address" required maxLength={300} disabled={pending} />
        <CountrySelect label="Hotel country" value={country} onChange={v => { setCountry(v); setCity(""); setCities([]); }} onOptions={setCountries} disabled={pending} required />
        {country && <CitySelect label="Hotel city" countryCodes={[country]} value={city} onChange={setCity} onOptions={setCities} disabled={pending} required />}
        <FormField label="Star rating" name="starRating" type="number" min={1} max={5} step={1} defaultValue="3" required disabled={pending} />
        <FormField label="Description" name="description" maxLength={2000} disabled={pending} />
        <FormField label="Amenities (comma separated)" name="amenities" maxLength={1529} disabled={pending} />
      </> : <>
        <FormField label="Airline code" name="code" required maxLength={10} disabled={pending} />
        <FormField label="Airline logo (JPG or PNG)" name="logo" type="file" accept="image/jpeg,image/png" required disabled={pending} />
      </>}
      <Button type="submit" pending={pending}>Create {kind}</Button>
    </form>
  </section>;
}
