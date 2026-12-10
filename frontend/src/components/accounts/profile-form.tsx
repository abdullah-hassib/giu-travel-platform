"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { parseUser, type User } from "@/lib/api/contracts";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { serverFields, validName, validPhone, type FieldErrors } from "@/lib/accounts/validation";
import { Button, LinkButton } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert, PageState } from "../ui/status";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { CurrencySelect } from "@/components/reference/currency-select";

export function AccountProfile() {
  const { user } = useAuth();
  // Discard the previous identity's form/draft if another tab signs into a different account.
  return user ? <ProfileForm key={user.id} /> : null;
}

export function ProfileForm() {
  const auth = useAuth();
  const [profile, setProfile] = useState<User | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [currency, setCurrency] = useState("");
  const [codes, setCodes] = useState<string[]>([]);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deactivateError, setDeactivateError] = useState("");
  const busy = useRef(false);
  const load = useCallback(async (signal?: AbortSignal) => {
    try {
      const user = parseUser(await api.request<unknown>("/users/me", { signal }));
      if (signal?.aborted) return;
      setProfile(user); setName(user.fullName); setPhone(user.phone ?? ""); setCurrency(user.preferredCurrency ?? ""); setLoadError("");
    } catch (failure) { if (!signal?.aborted) setLoadError(errorMessage(failure)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); queueMicrotask(() => { if (!controller.signal.aborted) void load(controller.signal); }); return () => controller.abort(); }, [load]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current || !profile) return;
    const next: FieldErrors = {
      fullName: validName(name) ? undefined : "Enter a name with 2–100 characters.",
      phone: validPhone(phone) ? undefined : "Enter a valid international phone number with country code, or leave it blank.",
      preferredCurrency: currency !== (profile.preferredCurrency ?? "") && !codes.includes(currency) ? "Choose a supported currency from the list." : undefined,
    };
    setErrors(next); setError(""); setSuccess("");
    if (Object.values(next).some(Boolean)) return;
    const patch: { fullName?: string; phone?: string | null; preferredCurrency?: string } = {};
    if (name.trim() !== profile.fullName) patch.fullName = name.trim();
    if ((phone.trim() || null) !== profile.phone) patch.phone = phone.trim() || null;
    if (currency !== (profile.preferredCurrency ?? "")) patch.preferredCurrency = currency;
    if (!Object.keys(patch).length) { setSuccess("No changes to save."); return; }
    busy.current = true; setPending(true);
    try {
      const saved = parseUser(await api.request<unknown>("/users/me", { method: "PATCH", json: patch }));
      setProfile(saved); setName(saved.fullName); setPhone(saved.phone ?? ""); setCurrency(saved.preferredCurrency ?? "");
      setSuccess("Profile saved."); await auth.reload();
    } catch (failure) { setError(errorMessage(failure)); setErrors(serverFields(failure, ["fullName", "phone", "preferredCurrency"])); }
    finally { busy.current = false; setPending(false); }
  }
  async function deactivate() {
    if (busy.current) return;
    busy.current = true; setPending(true); setDeactivateError("");
    try { await api.request<void>("/users/me", { method: "DELETE" }); auth.endSession("/"); }
    catch (failure) { setDeactivateError(errorMessage(failure)); }
    finally { busy.current = false; setPending(false); }
  }
  if (loading) return <PageState loading title="Loading your profile…" />;
  if (loadError || !profile) return <PageState title="Your profile couldn’t be loaded" description={loadError} action={<><Button onClick={() => { setLoading(true); void load(); }}>Try again</Button><LinkButton variant="secondary" href="/account/password">Change password</LinkButton></>} />;
  return <div className="account-columns"><section className="account-panel" aria-labelledby="profile-title"><h2 id="profile-title">Personal details</h2><p className="muted">{profile.email}</p>
    <form onSubmit={save} className="form-stack" noValidate aria-busy={pending}>
      {error && <Alert tone="error">{error}</Alert>}{success && <Alert tone="success">{success}</Alert>}
      <FormField label="Full name" name="fullName" autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} disabled={pending} error={errors.fullName} />
      <FormField label="Phone number" name="phone" type="tel" autoComplete="tel" value={phone} onChange={(event) => setPhone(event.target.value)} disabled={pending} hint="Include the international country code. Leave blank to clear." error={errors.phone} />
      <CurrencySelect value={currency} onChange={setCurrency} onOptions={setCodes} disabled={pending} error={errors.preferredCurrency} />
      <Button type="submit" pending={pending}>Save changes</Button>
    </form>
  </section><aside className="account-side"><section className="account-panel"><h2>Account security</h2><p className="muted">Use a strong, unique password.</p><LinkButton variant="secondary" href="/account/password">Change password</LinkButton></section>
    <section className="account-panel danger-zone" aria-labelledby="danger-title"><h2 id="danger-title">Deactivate account</h2><p className="muted">You will be signed out on every device. Upcoming confirmed bookings must be cancelled before your account can be deactivated.</p><Button variant="danger" disabled={pending} onClick={() => { setDeactivateError(""); setConfirm(true); }}>Deactivate account</Button></section></aside>
    <ConfirmDialog open={confirm} title="Deactivate your account?" confirmLabel="Deactivate account" pending={pending} onCancel={() => setConfirm(false)} onConfirm={() => void deactivate()}>
      <p>This disables your account and signs you out on every device. It does not cancel bookings. Your account stays active if the server rejects this request.</p>{deactivateError && <Alert tone="error">{deactivateError}</Alert>}
    </ConfirmDialog>
  </div>;
}
