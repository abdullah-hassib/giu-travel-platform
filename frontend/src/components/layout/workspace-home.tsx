"use client";

import { useAuth } from "@/lib/auth/session-provider";
import { ROLE_LABELS } from "@/lib/auth/routes";

export function WorkspaceHome({ title, description }: { title: string; description: string }) {
  const { user } = useAuth();
  if (!user) return null;
  return <section className="workspace-welcome">
    <p className="eyebrow">{title}</p><h1>Welcome back,<br /><span className="serif-accent">{user.fullName}.</span></h1>
    <p className="lead">{description}</p>
    <div className="identity-card"><span className="identity-avatar" aria-hidden="true">{user.fullName.slice(0, 1).toUpperCase()}</span>
      <div><strong>{user.fullName}</strong><p>{user.email}</p><small>{user.roles.map((role) => ROLE_LABELS[role]).join(" · ")}</small></div>
      <span className="role-chip">Signed in</span>
    </div>
  </section>;
}
