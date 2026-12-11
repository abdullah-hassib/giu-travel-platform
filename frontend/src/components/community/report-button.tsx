"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { usePathname } from "next/navigation";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { loginUrl } from "@/lib/auth/routes";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { Alert } from "../ui/status";

export type ReportTarget = "post" | "comment" | "review" | "itinerary";

/** GEN-09: report a post, comment, review or public itinerary once, with a reason. */
export function ReportButton({ targetType, targetId, what }: { targetType: ReportTarget; targetId: string; what: string }) {
  const auth = useAuth();
  const pathname = usePathname();
  const fieldId = useId();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  if (auth.status === "loading") return null;
  if (auth.status !== "authenticated") {
    return <Link className="text-link" href={loginUrl(typeof window === "undefined" ? pathname : `${pathname}${window.location.search}`)}>Sign in to report</Link>;
  }
  // The backend accepts reports from travelers only; staff use the moderation tools instead.
  if (!auth.user.roles.includes("traveler")) return null;
  if (done) return <small className="muted" role="status">{done}</small>;

  async function send() {
    const text = reason.trim();
    if (!text) { setError("Tell us briefly what is wrong."); return; }
    if (text.length > 500) { setError("Keep the reason to 500 characters."); return; }
    setPending(true); setError("");
    try {
      await api.request("/reports", { method: "POST", json: { targetType, targetId, reason: text } });
      setOpen(false); setDone("Reported. An administrator will review it.");
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 409) { setOpen(false); setDone("You have already reported this."); }
      else setError(errorMessage(failure));
    } finally { setPending(false); }
  }

  return <>
    <Button type="button" variant="quiet" onClick={() => setOpen(true)} aria-label={`Report ${what}`}>Report</Button>
    <ConfirmDialog open={open} title={`Report this ${what}?`} confirmLabel="Send report" pending={pending}
      onCancel={() => { setOpen(false); setError(""); }} onConfirm={() => void send()}>
      <p>Reports go to the site administrators. Each person can report the same {what} once.</p>
      <div className="field" style={{ marginTop: 16 }}>
        <label htmlFor={fieldId}>Reason</label>
        <textarea id={fieldId} value={reason} maxLength={500} rows={4} onChange={(event) => setReason(event.target.value)}
          style={{ width: "100%", padding: ".8rem", border: "1px solid #aabbb3", borderRadius: 7, font: "inherit" }} />
        <small className="muted">{reason.trim().length} / 500</small>
      </div>
      {error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </>;
}
