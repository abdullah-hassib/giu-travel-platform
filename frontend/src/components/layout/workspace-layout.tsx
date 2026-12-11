"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import type { UserRole } from "@/lib/api/contracts";
import { SessionGuard } from "../auth/session-guard";

export interface NavigationItem { label: string; href: string; available: boolean }

export function WorkspaceLayout({ children, title, items, roles, allowPasswordChange = false }:
  { children: ReactNode; title: string; items: readonly NavigationItem[]; roles?: readonly UserRole[]; allowPasswordChange?: boolean }) {
  const pathname = usePathname();
  return <SessionGuard roles={roles} allowPasswordChange={allowPasswordChange}>
    <div className="container workspace">
      <aside className="workspace-sidebar"><p className="eyebrow">Your workspace</p><h2>{title}</h2>
        <nav aria-label={`${title} navigation`}><ul>{items.map((item) => <li key={item.href}>{item.available ?
          <Link href={item.href} aria-current={pathname === item.href ? "page" : undefined}>{item.label}<span aria-hidden="true">↗</span></Link> :
          <span className="nav-unavailable" aria-disabled="true">{item.label}<small>Coming soon</small></span>}</li>)}</ul></nav>
      </aside>
      <div className="workspace-content">{children}</div>
    </div>
  </SessionGuard>;
}
