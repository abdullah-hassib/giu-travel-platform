"use client";

import { useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import type { UserRole } from "@/lib/api/contracts";
import { useAuth } from "@/lib/auth/session-provider";
import { loginUrl, roleHome } from "@/lib/auth/routes";
import { Button, LinkButton } from "../ui/button";
import { PageState } from "../ui/status";

// UX only: never render private children until /auth/me has supplied an allowed identity.
export function SessionGuard({ children, roles, allowPasswordChange = false }:
  { children: ReactNode; roles?: readonly UserRole[]; allowPasswordChange?: boolean }) {
  const auth = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    if (auth.status === "guest") router.replace(loginUrl(`${window.location.pathname}${window.location.search}${window.location.hash}`));
    else if (auth.status === "authenticated" && auth.user.mustChangePassword && !allowPasswordChange) router.replace("/account/password");
  }, [auth.status, auth.user, allowPasswordChange, pathname, router]);

  if (auth.status === "loading" || auth.status === "guest") return <PageState loading title="Checking your session…" />;
  if (auth.status === "error") return <PageState title="We couldn’t check your session" description={auth.error}
    action={<><Button onClick={() => void auth.reload()}>Try again</Button><LinkButton variant="secondary" href="/login">Sign in again</LinkButton></>} />;
  if (auth.user.mustChangePassword && !allowPasswordChange) return <PageState loading title="Opening your account…" />;
  if (roles && !roles.some((role) => auth.user.roles.includes(role))) return <PageState title="This area isn’t available to your account"
    description="Return to your workspace to continue." action={<LinkButton href={roleHome(auth.user)}>My workspace</LinkButton>} />;
  return <>{children}</>;
}
