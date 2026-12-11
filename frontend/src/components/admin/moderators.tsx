"use client";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { ROLE_LABELS } from "@/lib/auth/routes";
import { isId, MODERATOR_ROLES, parseModerator, type ModeratorCreated } from "@/lib/admin/contracts";
import { credentialError } from "@/lib/admin/credential-errors";
import { clearPasswords, validName, validEmail, validPassword, PASSWORD_HINT, type FieldErrors } from "@/lib/accounts/validation";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";
import { AdminHeading, SelectField } from "./shared";

export function Moderators() {
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  const [created, setCreated] = useState<ModeratorCreated | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current) return;
    const form = event.currentTarget; const data = new FormData(form);
    const fullName = String(data.get("fullName") ?? "").trim(), email = String(data.get("email") ?? "").trim().toLowerCase(), providerId = String(data.get("providerId") ?? "").trim().toLowerCase(), role = String(data.get("role"));
    const next = { fullName: validName(fullName) ? undefined : "Enter a name with 2–100 characters.", email: validEmail(email) ? undefined : "Enter a valid email address.", password: validPassword(String(data.get("password") ?? "")) ? undefined : PASSWORD_HINT, providerId: isId(providerId) ? undefined : "Enter one existing provider's 24-character hexadecimal ID." };
    setErrors(next); setError(""); setCreated(null);
    if (Object.values(next).some(Boolean) || !MODERATOR_ROLES.some((r) => r === role)) { data.delete("password"); return; }
    busy.current = true; setPending(true); clearPasswords(form, ["password"]);
    try {
      const result = parseModerator(await api.request<unknown>("/admin/moderators", { method: "POST", json: { fullName, email, password: data.get("password"), role, providerId } }));
      if (result.role !== role || result.providerId !== providerId || result.email !== email) throw new Error("The service returned a different moderator assignment.");
      setCreated(result); form.reset();
    } catch (failure) { setError(credentialError(failure, "create")); }
    finally { data.delete("password"); busy.current = false; setPending(false); }
  }
  return <><AdminHeading title="Moderators">Create an account assigned to exactly one existing airline or hotel.</AdminHeading>
    <div className="admin-panel"><p className="muted">Obtain the provider ID from the responsible hotel or airline administrator. Assign exactly one provider of the matching type. A hotel ID cannot be assigned to an airline moderator.</p>
      {error && <Alert tone="error">{error}</Alert>}{created && <Alert tone="success" title="Moderator created"><p>{created.fullName} ({created.email}) — {ROLE_LABELS[created.role]}, {created.providerType} ID {created.providerId}.</p><p>Share the temporary password through your team’s private process. The moderator must change it at first login, then sign in again. No password is shown or retained here.</p></Alert>}
      <form className="form-stack" onSubmit={submit} noValidate aria-label="Create moderator" aria-busy={pending}>
        <FormField label="Full name" name="fullName" autoComplete="name" required disabled={pending} error={errors.fullName} />
        <FormField label="Email address" name="email" type="email" autoComplete="email" required disabled={pending} error={errors.email} />
        <FormField label="Temporary password" name="password" type="password" autoComplete="new-password" required disabled={pending} hint={PASSWORD_HINT} error={errors.password} />
        <SelectField label="Moderator role" name="role" required disabled={pending}>{MODERATOR_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</SelectField>
        <FormField label="Existing provider ID" name="providerId" required disabled={pending} error={errors.providerId} hint="Exactly one matching hotel or airline. 24 hexadecimal characters." />
        <Button type="submit" pending={pending}>Create moderator</Button>
      </form>
    </div></>;
}
