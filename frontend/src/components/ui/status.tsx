import type { ReactNode } from "react";

export function Alert({ children, tone = "info", title }: { children: ReactNode; tone?: "info" | "success" | "error"; title?: string }) {
  return <div className={`alert alert--${tone}`} role={tone === "error" ? "alert" : "status"}>
    {title && <strong>{title}</strong>}<div>{children}</div>
  </div>;
}
export function PageState({ title, description, action, loading = false }:
  { title: string; description?: string; action?: ReactNode; loading?: boolean }) {
  return <section className="page-state" aria-busy={loading || undefined}>
    {loading ? <span className="spinner spinner--large" aria-hidden="true" /> : <span className="state-mark" aria-hidden="true">↗</span>}
    <h2 role={loading ? "status" : undefined}>{title}</h2>
    {description && <p className="muted">{description}</p>}
    {action && <div className="actions">{action}</div>}
  </section>;
}
export function Skeleton({ label = "Loading content" }: { label?: string }) {
  return <div className="skeleton" role="status" aria-label={label}><span /><span /><span /></div>;
}
