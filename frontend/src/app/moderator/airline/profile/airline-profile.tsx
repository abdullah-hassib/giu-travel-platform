"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import styles from "../../../flights/flights.module.css";
import type { AssignedAirline } from "../airline-contracts";
import { PolicyEditor, type PolicyChange } from "./policy-editor";

const maxLogoBytes = 5 * 1024 * 1024;

function AirlineLogo({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  const safe = /^\/api\/media\/[\da-z-]+$/i.test(url) || /^https?:\/\//i.test(url);
  if (failed || !safe) return <small className="muted">Logo unavailable</small>;
  // Provider-managed legacy URLs and backend media can both serve this image.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="Airline logo" width={96} height={96} style={{ objectFit: "contain" }}
    referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function ProfileEditor({ initial }: { initial: AssignedAirline }) {
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [code, setCode] = useState(initial.code);
  const [pending, setPending] = useState<"profile" | "logo" | PolicyChange["kind"]>();
  const [feedback, setFeedback] = useState<{ success: boolean; message: string }>();
  const [nameError, setNameError] = useState("");
  const [logoError, setLogoError] = useState("");
  const path = `/airlines/${encodeURIComponent(profile.id)}`;

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(undefined);
    const nextName = name.trim();
    const nextCode = code.trim().toUpperCase();
    if (nextName.length < 2) {
      setNameError("Enter a name with at least two characters.");
      return;
    }
    setNameError("");
    if (!nextCode) {
      setFeedback({ success: false, message: "Enter an airline code." });
      return;
    }
    setPending("profile");
    try {
      const updated = await api.request<AssignedAirline>(path, {
        method: "PATCH", json: { name: nextName, code: nextCode },
      });
      setProfile(updated);
      setName(updated.name);
      setCode(updated.code);
      setFeedback({ success: true, message: "Airline profile saved." });
    } catch (error) {
      setFeedback({ success: false, message: errorMessage(error) });
    } finally {
      setPending(undefined);
    }
  }

  async function uploadLogo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const body = new FormData(form);
    const file = body.get("file");
    setFeedback(undefined);
    if (!(file instanceof File) || file.size === 0 || file.size > maxLogoBytes
      || !["image/png", "image/jpeg"].includes(file.type)) {
      setLogoError("Choose a JPG or PNG image up to 5 MB.");
      return;
    }
    setLogoError("");
    setPending("logo");
    try {
      setProfile(await api.request<AssignedAirline>(`${path}/logo`, { method: "POST", body }));
      form.reset();
      setFeedback({ success: true, message: "Airline logo updated." });
    } catch (error) {
      setFeedback({ success: false, message: errorMessage(error) });
    } finally {
      setPending(undefined);
    }
  }

  async function savePolicy(change: PolicyChange) {
    setPending(change.kind);
    try {
      const updated = await api.request<AssignedAirline>(`${path}/${change.kind}`, { method: "PUT", json: change.data });
      setProfile(updated);
      return updated;
    } finally {
      setPending(undefined);
    }
  }

  return <div className={styles.results}>
    <section className={styles.panel}>
      <header><h2>{profile.name}</h2><p className="muted">{profile.code} · {profile.status === "active" ? "Active" : "Deactivated"}</p></header>
      {feedback && <Alert tone={feedback.success ? "success" : "error"}>{feedback.message}</Alert>}
      <form className={styles.bookingFields} onSubmit={(event) => void saveProfile(event)}>
        <div className={styles.grid}>
          <FormField label="Airline name" name="name" value={name} minLength={2} maxLength={100}
            required disabled={!!pending} error={nameError} onChange={(event) => setName(event.target.value)} />
          <FormField label="Airline code" name="code" value={code} maxLength={10}
            required disabled={!!pending} onChange={(event) => setCode(event.target.value)} />
        </div>
        <div><Button type="submit" pending={pending === "profile"} disabled={!!pending}>Save profile</Button></div>
      </form>
    </section>
    <section className={styles.panel}>
      <h2>Airline logo</h2>
      <AirlineLogo key={profile.logoUrl} url={profile.logoUrl} />
      <form className={styles.bookingFields} onSubmit={(event) => void uploadLogo(event)}>
        <FormField label="Logo file" name="file" type="file" accept="image/png,image/jpeg" required
          disabled={!!pending} hint="JPG or PNG, up to 5 MB" error={logoError} />
        <div><Button type="submit" variant="secondary" pending={pending === "logo"} disabled={!!pending}>Upload logo</Button></div>
      </form>
    </section>
    <PolicyEditor profile={profile} onSave={savePolicy} busy={!!pending}
      pending={pending === "baggage-policy" || pending === "cancellation-policy" ? pending : undefined} />
  </div>;
}

export function AirlineProfile() {
  const [profile, setProfile] = useState<AssignedAirline>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    api.request<AssignedAirline>("/airlines/assigned", { signal: controller.signal }).then(
      (result) => { if (!controller.signal.aborted) setProfile(result); },
      (failure) => { if (!controller.signal.aborted) setError(errorMessage(failure)); },
    );
    return () => controller.abort();
  }, [attempt]);

  if (error) return <PageState title="Airline profile unavailable" description={error}
    action={<Button onClick={() => { setError(""); retry((count) => count + 1); }}>Try again</Button>} />;
  if (!profile) return <Skeleton label="Loading assigned airline" />;
  return <ProfileEditor key={profile.id} initial={profile} />;
}
