"use client";

import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { parseUser } from "@/lib/api/contracts";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { clearPasswords, PASSWORD_HINT, serverFields, validPassword, type FieldErrors } from "@/lib/accounts/validation";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";

export function PasswordForm() {
  const auth = useAuth();
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const next: FieldErrors = {
      currentPassword: data.get("currentPassword") ? undefined : "Enter your current password.",
      newPassword: validPassword(String(data.get("newPassword") ?? "")) ? undefined : PASSWORD_HINT,
      confirmPassword: data.get("newPassword") === data.get("confirmPassword") ? undefined : "Passwords must match.",
    };
    if (auth.user?.mustChangePassword && data.get("currentPassword") === data.get("newPassword")) next.newPassword = "Choose a password different from the temporary password.";
    setErrors(next); setError("");
    if (Object.values(next).some(Boolean)) return;
    busy.current = true; setPending(true);
    clearPasswords(form, ["currentPassword", "newPassword", "confirmPassword"]); data.delete("confirmPassword");
    try {
      // Refresh an expired access cookie via the unambiguous identity endpoint first.
      parseUser(await api.request<unknown>("/auth/me"));
      await api.request<void>("/auth/change-password", { method: "PATCH", retryUnauthorized: false,
        json: { currentPassword: data.get("currentPassword"), newPassword: data.get("newPassword") } });
      auth.endSession("/login?reason=password-changed");
    } catch (failure) {
      setError(errorMessage(failure));
      setErrors(failure instanceof ApiError && failure.status === 401 && failure.message === "Current password is incorrect" ?
        { currentPassword: failure.message } : serverFields(failure, ["currentPassword", "newPassword"]));
    } finally { data.delete("currentPassword"); data.delete("newPassword"); busy.current = false; setPending(false); }
  }
  return <form className="form-stack" onSubmit={submit} noValidate aria-busy={pending}>
    {auth.user?.mustChangePassword && <Alert title="New password required">Replace your temporary password before using your workspace.</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    <FormField label="Current password" name="currentPassword" type="password" autoComplete="current-password" required disabled={pending} error={errors.currentPassword} />
    <FormField label="New password" name="newPassword" type="password" autoComplete="new-password" required disabled={pending} hint={PASSWORD_HINT} error={errors.newPassword} />
    <FormField label="Confirm new password" name="confirmPassword" type="password" autoComplete="new-password" required disabled={pending} error={errors.confirmPassword} />
    <p className="form-note">Changing your password signs you out on every device. Sign in again with the new password.</p>
    <Button type="submit" pending={pending}>{pending ? "Changing password…" : "Change password"}</Button>
  </form>;
}
