"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Pagination } from "@/components/ui/pagination";
import { Alert } from "@/components/ui/status";
import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import { errorMessage } from "@/lib/api/errors";
import { useResource } from "@/lib/itineraries/use-resource";
import { AdminHeading, ListState, StatusBadge } from "./shared";

// reports.service.ts reportView. Owned by MK (GEN-09/GEN-10), shown inside Hassib's admin layout.
interface Report {
  id: string; targetType: "post" | "comment" | "review" | "itinerary"; targetId: string; targetAuthorId: string;
  targetPreview: string; reason: string; reporterName: string;
  status: "open" | "dismissed" | "hidden" | "deleted"; createdAt: string; resolvedAt: string | null;
}
type Action = "dismiss" | "hide" | "delete";
const STATUSES = ["open", "dismissed", "hidden", "deleted"] as const;
const asReports = (value: unknown) => value as PageResult<Report>;
const when = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeStyle: "short" });

const ACTION_TEXT: Record<Action, { title: string; label: string; body: string; done: string }> = {
  dismiss: { title: "Dismiss this report?", label: "Dismiss report", body: "The content stays visible. Only this report is closed.", done: "Report dismissed. The content is unchanged." },
  hide: { title: "Hide this content?", label: "Hide content", body: "Readers will no longer see it; its author and admins still can. Every other open report on the same content is closed too.", done: "Content hidden. Other open reports on it were closed." },
  delete: { title: "Delete this content?", label: "Delete content", body: "The content is removed for everyone (a post loses its comments, likes and images). This can’t be undone. Other open reports on it are closed too.", done: "Content deleted. Other open reports on it were closed." },
};

/** Where an admin can check the visibility change for themselves, when the target has a page. */
function contentLink(report: Report) {
  if (report.targetType === "post") return `/blog/${report.targetId}`;
  if (report.targetType === "itinerary") return `/itineraries/${report.targetId}`;
  return null;
}

export function Reports() {
  const [status, setStatus] = useState<Report["status"]>("open");
  const [page, setPage] = useState(1);
  const list = useResource(`/admin/reports?status=${status}&page=${page}`, asReports);
  const [pendingAction, setPendingAction] = useState<{ report: Report; action: Action }>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<{ report: Report; message: string }>();

  async function resolve() {
    if (!pendingAction) return;
    setBusy(true); setError("");
    try {
      const report = await api.request<Report>(`/admin/reports/${pendingAction.report.id}`, { method: "PATCH", json: { action: pendingAction.action } });
      setResult({ report, message: ACTION_TEXT[pendingAction.action].done });
      setPendingAction(undefined);
      list.refresh();
    } catch (failure) { setError(errorMessage(failure)); } // 409 if another admin already resolved it
    finally { setBusy(false); }
  }

  const rows = list.value?.data ?? [];
  const link = result && contentLink(result.report);
  return <>
    <AdminHeading title="Reports">Content reported by travelers: posts, comments, hotel reviews and public itineraries. Oldest first, so nothing waits too long.</AdminHeading>
    {result && <Alert tone="success" title={`Report status: ${result.report.status}`}>
      <p>{result.message}</p>
      {link && result.report.status !== "dismissed" && <p><Link className="text-link" href={link} target="_blank">Check that it’s gone from the public page ↗</Link></p>}
      <p><Link className="text-link" href="/admin/audit">The action is recorded in Audit history ↗</Link></p>
    </Alert>}
    <section className="admin-panel" aria-labelledby="report-filter">
      <h2 id="report-filter">Queue</h2>
      <div className="admin-filters">
        <div className="field"><label htmlFor="report-status">Status</label>
          <select id="report-status" value={status} onChange={(event) => { setStatus(event.target.value as Report["status"]); setPage(1); setResult(undefined); }}>
            {STATUSES.map((value) => <option key={value} value={value}>{value === "open" ? "Open (needs a decision)" : value[0].toUpperCase() + value.slice(1)}</option>)}
          </select></div>
      </div>
    </section>
    <ListState loading={list.loading} error={list.error} empty={!list.loading && !list.error && rows.length === 0} refresh={list.refresh} />
    {rows.length > 0 && <div className="admin-table-scroll"><table className="admin-table">
      <caption>{list.value?.meta.total} {status} report{list.value?.meta.total === 1 ? "" : "s"}</caption>
      <thead><tr><th scope="col">Reported content</th><th scope="col">Reason</th><th scope="col">Reporter</th><th scope="col">Status</th>{status === "open" && <th scope="col">Decision</th>}</tr></thead>
      <tbody>{rows.map((report) => <tr key={report.id}>
        <th scope="row">{report.targetType}<span>“{report.targetPreview}”</span>
          {contentLink(report) && <small><Link className="text-link" href={contentLink(report)!} target="_blank">Open {report.targetType} ↗</Link></small>}</th>
        <td>{report.reason}</td>
        <td>{report.reporterName}<span className="muted">{when.format(new Date(report.createdAt))}</span></td>
        <td><StatusBadge value={report.status} />{report.resolvedAt && <span className="muted">{when.format(new Date(report.resolvedAt))}</span>}</td>
        {status === "open" && <td><div className="admin-row-actions">
          <Button variant="secondary" onClick={() => { setPendingAction({ report, action: "dismiss" }); setError(""); }}>Dismiss</Button>
          <Button variant="secondary" onClick={() => { setPendingAction({ report, action: "hide" }); setError(""); }}>Hide content</Button>
          <Button variant="danger" onClick={() => { setPendingAction({ report, action: "delete" }); setError(""); }}>Delete content</Button>
        </div></td>}
      </tr>)}</tbody>
    </table></div>}
    {list.value && <Pagination meta={list.value.meta} pending={list.loading} onPageChange={setPage} />}
    <ConfirmDialog open={!!pendingAction} title={pendingAction ? ACTION_TEXT[pendingAction.action].title : ""} pending={busy}
      confirmLabel={pendingAction ? ACTION_TEXT[pendingAction.action].label : "Confirm"}
      onCancel={() => { setPendingAction(undefined); setError(""); }} onConfirm={() => void resolve()}>
      {pendingAction && <><p>{pendingAction.report.targetType}: “{pendingAction.report.targetPreview}”</p><p style={{ marginTop: 10 }}>{ACTION_TEXT[pendingAction.action].body}</p></>}
      {error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </>;
}
