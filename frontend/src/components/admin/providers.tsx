"use client";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { isId, PROVIDER_TYPES, type ProviderType } from "@/lib/admin/contracts";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { FormField } from "../ui/form-field";
import { Alert } from "../ui/status";
import { AdminHeading, SelectField, StatusBadge } from "./shared";

interface Command { type: ProviderType; id: string; action: "deactivate" | "reactivate" }
export function Providers() {
  const [command, setCommand] = useState<Command | null>(null);
  const [confirmed, setConfirmed] = useState<Command | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const busy = useRef(false);
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    const type = String(data.get("type")), id = String(data.get("providerId") ?? "").trim().toLowerCase(), action = String(data.get("action"));
    setError(""); setConfirmed(null);
    if (!isId(id)) { setError("Enter an existing provider's 24-character hexadecimal ID."); return; }
    if (!PROVIDER_TYPES.some((t) => t === type) || !["deactivate", "reactivate"].includes(action)) { setError("Choose a supported provider type and action."); return; }
    setCommand({ type: type as ProviderType, id, action: action as Command["action"] });
  }
  async function apply() {
    if (!command || busy.current) return;
    busy.current = true; setPending(true); setError("");
    try { await api.request<void>(`/admin/providers/${command.type}/${command.id}/${command.action}`, { method: "PATCH" }); setConfirmed(command); setCommand(null); }
    catch (failure) { setError(errorMessage(failure)); }
    finally { busy.current = false; setPending(false); }
  }
  return <><AdminHeading title="Providers">Manage provider availability. Hotel and airline creation/editing remain with their domain teams.</AdminHeading>
    <div className="admin-panel"><p>Use an existing provider ID supplied by the responsible hotel or airline administrator. Confirm the provider type and ID carefully before changing its availability.</p>
      {!command && error && <Alert tone="error">{error}</Alert>}
      {confirmed && <Alert tone="success" title="Provider command confirmed"><p>{confirmed.type} · {confirmed.id}</p><p>Last confirmed status: <StatusBadge value={confirmed.action === "deactivate" ? "deactivated" : "active"} />. Another administrator may change it later.</p></Alert>}
      <form className="form-stack" aria-label="Provider status command" onSubmit={review} noValidate>
        <SelectField label="Provider type" name="type"><option value="hotel">Hotel</option><option value="airline">Airline</option></SelectField>
        <FormField label="Existing provider ID" name="providerId" required hint="24 hexadecimal characters identifying an existing hotel or airline." />
        <SelectField label="Status action" name="action"><option value="deactivate">Deactivate</option><option value="reactivate">Reactivate</option></SelectField>
        <Button type="submit">Review provider change</Button>
      </form>
    </div>
    <section className="admin-panel"><h2>Provider profiles</h2><p>Hotel and airline profile creation/editing tools will appear here when available. You can manage existing providers’ availability above.</p></section>
    <ConfirmDialog open={!!command} title={command?.action === "reactivate" ? "Reactivate provider?" : "Deactivate provider?"} confirmLabel="Confirm provider change" pending={pending} onCancel={() => { setCommand(null); setError(""); }} onConfirm={() => void apply()}>
      <p>{command?.type} · {command?.id}</p><p>{command?.action === "deactivate" ? "New bookings will be blocked and this provider will be hidden from search. Existing Confirmed bookings remain valid." : "This provider will be available for search and new bookings again."}</p>{error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
  </>;
}
