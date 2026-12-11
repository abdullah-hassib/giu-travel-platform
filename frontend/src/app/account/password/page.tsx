"use client";

import { SessionGuard } from "@/components/auth/session-guard";
import { PasswordForm } from "@/components/accounts/password-form";
import { LinkButton } from "@/components/ui/button";
import { useAuth } from "@/lib/auth/session-provider";

export default function PasswordRequiredPage() {
  const { user } = useAuth();
  return <SessionGuard allowPasswordChange><div className="container account-page"><section className="account-panel password-panel"><p className="eyebrow">Account security</p><h1>Change your password</h1><PasswordForm key={user?.id} /><LinkButton variant="secondary" href="/">Back to discover</LinkButton></section></div></SessionGuard>;
}
