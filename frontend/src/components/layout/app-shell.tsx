"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth/session-provider";
import { ROLE_LABELS, roleHome } from "@/lib/auth/routes";
import { errorMessage } from "@/lib/api/errors";
import { Button, LinkButton } from "../ui/button";
import { Alert } from "../ui/status";
import { ConfirmDialog } from "../ui/confirm-dialog";

export function Brand() {
  return <Link href="/" className="brand" aria-label="GIU Travel home">
    <span className="brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none"><path d="m4 12 16-8-8 16-2-6-6-2Z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" /><path d="m10 14 5-5" stroke="currentColor" strokeWidth="1.6" /></svg></span>
    <span>GIU<span className="brand-light"> travel</span></span>
  </Link>;
}

// headerActions is Omar's future NotificationBell slot. It ships empty in H1.
export function AppShell({ children, headerActions }: { children: ReactNode; headerActions?: ReactNode }) {
  const auth = useAuth();
  const pathname = usePathname();
  const [confirmLogout, setConfirmLogout] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function logout() {
    if (pending) return;
    setPending(true);
    setError("");
    // Private-page SessionGuard owns the login redirect after revocation.
    // A second competing redirect here would race that guard.
    try { await auth.logout(); setConfirmLogout(false); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { setPending(false); }
  }
  if (pathname === "/login") return <><a className="skip-link" href="#main-content">Skip to content</a><main id="main-content" tabIndex={-1}>{children}</main></>;
  return <>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="site-header"><div className="container header-inner">
      <Brand />
      <nav className="main-nav" aria-label="Main navigation">
        <Link href="/">Discover</Link>
        <Link href="/flights">Flights</Link>
        <Link href="/hotels">Hotels</Link>
        <Link href="/itineraries">Itineraries</Link>
        <Link href="/blog">Journal</Link>
        {auth.status === "authenticated" && !auth.user.mustChangePassword && <Link href="/account">My account</Link>}
        {auth.status === "authenticated" && <Link href={roleHome(auth.user)}>My workspace</Link>}
      </nav>
      <div className="header-actions">
        {headerActions}
        {auth.status === "authenticated" ? <>
          <span className="role-chip">{auth.user.mustChangePassword ? "Action required" : ROLE_LABELS[auth.user.roles[0]]}</span>
          <Button variant="quiet" onClick={() => setConfirmLogout(true)}>Sign out</Button>
        </> : auth.status === "loading" ? <span className="muted session-check" role="status">Checking session…</span> :
          <LinkButton href="/login" variant="secondary">Sign in <span aria-hidden="true">↗</span></LinkButton>}
      </div>
    </div></header>
    <main id="main-content" tabIndex={-1}>{children}</main>
    <footer className="site-footer"><div className="container footer-inner"><Brand /><p>Make room for your next journey.</p><small>GIU Travel · 2026</small></div></footer>
    <ConfirmDialog open={confirmLogout} title="Sign out of your account?" confirmLabel="Sign out" pending={pending}
      onCancel={() => { setConfirmLogout(false); setError(""); }} onConfirm={() => void logout()}>
      <p>You can sign in again whenever you’re ready.</p>{error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </>;
}
