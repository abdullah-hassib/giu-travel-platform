"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/auth/session-provider";
import { roleHome, safeReturnUrl } from "@/lib/auth/routes";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";
import Link from "next/link";
import { validEmail } from "@/lib/accounts/validation";

export function LoginForm() {
  const auth = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<{ email?: string; password?: string }>({});
  const returnTo = params.get("returnTo");

  useEffect(() => {
    if (auth.status === "authenticated") router.replace(auth.user.mustChangePassword ? roleHome(auth.user) : safeReturnUrl(returnTo, roleHome(auth.user)));
  }, [auth.status, auth.user, returnTo, router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const fields = new FormData(form);
    const email = String(fields.get("email") ?? "").trim();
    const errors = {
      email: validEmail(email) ? undefined : "Enter a valid email address.",
      password: fields.get("password") ? undefined : "Enter your password.",
    };
    setFieldErrors(errors);
    if (errors.email || errors.password) return;
    fields.set("email", email);
    setPending(true);
    setError("");
    // Clear the password input immediately; never copy it into React/application state.
    const passwordInput = form.elements.namedItem("password");
    if (passwordInput instanceof HTMLInputElement) passwordInput.value = "";
    try { await auth.login(fields); }
    catch (failure) {
      setError(failure instanceof ApiError && failure.status === 401 && failure.message !== "Account suspended" ?
        "Invalid email or password." : failure instanceof ApiError && failure.status === 429 && failure.message === "Account temporarily locked" ?
        "Account temporarily locked. After five failed attempts, the server locks the account for 15 minutes. Try again when the lockout ends." : errorMessage(failure));
    } finally { fields.delete("password"); setPending(false); }
  }

  return <form onSubmit={submit} noValidate className="form-stack" aria-busy={pending}>
    {params.get("reason") === "password-changed" && <Alert tone="success">Password changed. Sign in again with your new password.</Alert>}
    {error && <Alert tone="error">{error}</Alert>}
    <FormField label="Email address" name="email" type="email" autoComplete="username" required disabled={pending} error={fieldErrors.email} placeholder="you@example.com" />
    <FormField label="Password" name="password" type="password" autoComplete="current-password" required disabled={pending} error={fieldErrors.password} />
    <Button type="submit" pending={pending}>{pending ? "Signing in…" : "Sign in"}<span aria-hidden="true">↗</span></Button>
    <p className="form-note">Need help accessing your account? Contact your platform administrator.</p>
    <p className="form-note">New here? <Link className="text-link" href={`/register${returnTo ? `?returnTo=${encodeURIComponent(safeReturnUrl(returnTo))}` : ""}`}>Create an account</Link></p>
  </form>;
}
