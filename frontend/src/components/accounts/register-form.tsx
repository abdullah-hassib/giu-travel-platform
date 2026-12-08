"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { parseUser } from "@/lib/api/contracts";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { loginUrl, roleHome, safeReturnUrl } from "@/lib/auth/routes";
import { clearPasswords, PASSWORD_HINT, serverFields, validEmail, validName, validPassword, type FieldErrors } from "@/lib/accounts/validation";
import { Button, LinkButton } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";

export function RegisterForm() {
  const auth = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const returnTo = safeReturnUrl(params.get("returnTo"), "/my");
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [created, setCreated] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [error, setError] = useState("");
  useEffect(() => { if (auth.status === "authenticated") router.replace(roleHome(auth.user)); }, [auth.status, auth.user, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy.current) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    const fullName = String(data.get("fullName") ?? "").trim();
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const next: FieldErrors = {
      fullName: validName(fullName) ? undefined : "Enter a name with 2–100 characters.",
      email: validEmail(email) ? undefined : "Enter a valid email address.",
      password: validPassword(String(data.get("password") ?? "")) ? undefined : PASSWORD_HINT,
      confirmPassword: data.get("password") === data.get("confirmPassword") ? undefined : "Passwords must match.",
      termsAccepted: data.get("termsAccepted") === "on" ? undefined : "Accept the terms and privacy policy to register.",
    };
    setErrors(next); setError("");
    if (Object.values(next).some(Boolean)) return;
    busy.current = true; setPending(true);
    clearPasswords(form, ["password", "confirmPassword"]);
    data.delete("confirmPassword");
    try {
      parseUser(await api.request<unknown>("/auth/register", { method: "POST", access: "public",
        json: { fullName, email, password: data.get("password"), termsAccepted: true } }));
      setCreated(true); // Register returns a user, not authentication cookies or {user}.
    } catch (failure) {
      setError(errorMessage(failure));
      setErrors(failure instanceof ApiError && failure.status === 409 ? { email: failure.message } : serverFields(failure, ["fullName", "email", "password", "termsAccepted"]));
    } finally { data.delete("password"); busy.current = false; setPending(false); }
  }
  if (created) return <div className="form-stack"><Alert tone="success" title="Account created">Sign in with your new account to continue.</Alert><LinkButton href={loginUrl(returnTo)}>Continue to sign in</LinkButton></div>;
  return <form className="form-stack" onSubmit={submit} noValidate aria-busy={pending}>
    {error && <Alert tone="error">{error}</Alert>}
    <FormField label="Full name" name="fullName" autoComplete="name" required disabled={pending} error={errors.fullName} />
    <FormField label="Email address" name="email" type="email" autoComplete="username" required disabled={pending} error={errors.email} />
    <FormField label="Password" name="password" type="password" autoComplete="new-password" required disabled={pending} hint={PASSWORD_HINT} error={errors.password} />
    <FormField label="Confirm password" name="confirmPassword" type="password" autoComplete="new-password" required disabled={pending} error={errors.confirmPassword} />
    <div className="field"><label className="consent-label"><input name="termsAccepted" type="checkbox" required disabled={pending} aria-invalid={!!errors.termsAccepted} aria-describedby={errors.termsAccepted ? "terms-error" : undefined} />I accept the terms and privacy policy.</label>{errors.termsAccepted && <small id="terms-error" className="field-error">{errors.termsAccepted}</small>}</div>
    <Button type="submit" pending={pending}>{pending ? "Creating account…" : "Create account"}</Button>
    <p className="form-note">Already have an account? <Link className="text-link" href={loginUrl(returnTo)}>Sign in</Link></p>
  </form>;
}
