"use client";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth/session-provider";
import { Button } from "../ui/button";
import { PageState } from "../ui/status";

export function AdminIdentity({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  return user ? <div key={user.id} className="admin-page">{children}</div> : null;
}
export function AdminHeading({ title, children }: { title: string; children: ReactNode }) {
  return <header className="admin-heading"><p className="eyebrow">Administration</p><h1>{title}</h1><p className="muted">{children}</p></header>;
}
export function StatusBadge({ value }: { value: string }) { return <span className="admin-status">{value}</span>; }
export function ListState({ loading, error, empty, refresh }: { loading: boolean; error: string; empty: boolean; refresh: () => void }) {
  return loading || error || empty ? <PageState loading={loading} title={loading ? "Loading results…" : error ? "Results unavailable" : "No matching results"} description={error || (!loading ? "Change your filters or check another page." : undefined)} action={error ? <Button onClick={refresh}>Try again</Button> : undefined} /> : null;
}
export function SelectField({ label, name, children, ...props }: React.SelectHTMLAttributes<HTMLSelectElement> & { label: string; name: string }) {
  return <div className="field"><label htmlFor={`admin-${name}`}>{label}</label><select id={`admin-${name}`} name={name} {...props}>{children}</select></div>;
}
