"use client";
import { useRef, useState, type FormEvent } from "react";
import { api } from "@/lib/api/client";
import { USER_ROLES, USER_STATUSES } from "@/lib/api/contracts";
import { errorMessage } from "@/lib/api/errors";
import { ROLE_LABELS } from "@/lib/auth/routes";
import { accountAction, listPath, parseAccounts, type AdminAccount } from "@/lib/admin/contracts";
import { useAdminList } from "@/lib/admin/use-admin-list";
import { credentialError } from "@/lib/admin/credential-errors";
import { clearPasswords, PASSWORD_HINT, validPassword } from "@/lib/accounts/validation";
import { Button } from "../ui/button";
import { ConfirmDialog } from "../ui/confirm-dialog";
import { FormField } from "../ui/form-field";
import { Pagination } from "../ui/pagination";
import { Alert } from "../ui/status";
import { AdminHeading, ListState, SelectField, StatusBadge } from "./shared";

function PasswordReset({ account, close, complete }: { account: AdminAccount; close: () => void; complete: () => void }) {
  const form = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  async function reset() {
    if (busy.current || !form.current) return;
    const data = new FormData(form.current);
    if (!validPassword(String(data.get("password") ?? ""))) { data.delete("password"); setError(PASSWORD_HINT); return; }
    busy.current = true; setPending(true); setError(""); clearPasswords(form.current, ["password"]);
    try { await api.request<void>(`/admin/users/${account.id}/reset-password`, { method: "POST", json: { password: data.get("password") } }); complete(); }
    catch (failure) { setError(credentialError(failure, "reset")); }
    finally { data.delete("password"); busy.current = false; setPending(false); }
  }
  return <ConfirmDialog open title="Reset temporary password?" confirmLabel="Reset password" pending={pending} onCancel={() => { form.current?.reset(); close(); }} onConfirm={() => void reset()}>
    <p>Reset {account.fullName} ({account.email}). This revokes their sessions and requires a new password at the next login. Account status is preserved.</p>
    <form ref={form} className="form-stack" noValidate onSubmit={(event) => event.preventDefault()}>
      <FormField label="Temporary password" name="password" type="password" autoComplete="new-password" required disabled={pending} hint={PASSWORD_HINT} />
    </form>{error && <Alert tone="error">{error}</Alert>}
  </ConfirmDialog>;
}
export function Accounts() {
  const [filters, setFilters] = useState({ search: "", role: "", status: "" });
  const [page, setPage] = useState(1);
  const list = useAdminList(listPath("accounts", page, filters), parseAccounts);
  const [selection, setSelection] = useState<{ account: AdminAccount; action: "suspend" | "reactivate" } | null>(null);
  const [resetTarget, setResetTarget] = useState<AdminAccount | null>(null);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  function filter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const data = new FormData(event.currentTarget);
    setFilters({ search: String(data.get("search") ?? "").trim(), role: String(data.get("role") ?? ""), status: String(data.get("status") ?? "") }); setPage(1); setNotice("");
  }
  async function changeStatus() {
    if (!selection || locked.current) return;
    locked.current = true; setPending(true); setError("");
    try {
      await api.request<void>(`/admin/accounts/${selection.account.id}/${selection.action}`, { method: "PATCH" });
      setNotice(`${selection.account.fullName}: ${selection.action === "suspend" ? "suspension" : "reactivation"} confirmed by the backend.`);
      setSelection(null); list.refresh();
    } catch (failure) { setError(errorMessage(failure)); }
    finally { locked.current = false; setPending(false); }
  }
  return <><AdminHeading title="Accounts">Search travelers and moderators, manage access and issue temporary-password resets.</AdminHeading>
    <form className="admin-filters" onSubmit={filter} aria-label="Account filters">
      <FormField label="Name or email" name="search" type="search" />
      <SelectField label="Role" name="role"><option value="">All roles</option>{USER_ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</SelectField>
      <SelectField label="Account status" name="status"><option value="">All statuses</option>{USER_STATUSES.map((s) => <option key={s}>{s}</option>)}</SelectField>
      <Button type="submit">Apply filters</Button>
    </form>
    {notice && <Alert tone="success">{notice}</Alert>}
    <ListState loading={list.loading} error={list.error} empty={list.result?.data.length === 0} refresh={list.refresh} />
    {!!list.result?.data.length && <div className="admin-table-scroll" role="region" aria-label="Account results" tabIndex={0}><table className="admin-table"><caption>Accounts — ten per page</caption><thead><tr><th scope="col">Account</th><th scope="col">Roles</th><th scope="col">Status</th><th scope="col">Registered (UTC)</th><th scope="col">Actions</th></tr></thead><tbody>{list.result.data.map((account) => {
      const action = accountAction(account);
      return <tr key={account.id}><th scope="row"><strong>{account.fullName}</strong><span>{account.email}</span></th><td>{account.roles.map((r) => ROLE_LABELS[r]).join(", ")}</td><td><StatusBadge value={account.status} /></td><td>{account.createdAt ? new Date(account.createdAt).toISOString().slice(0, 10) : "Not available"}</td><td><div className="admin-row-actions">
        {action && <Button variant={action === "suspend" ? "danger" : "secondary"} onClick={() => { setError(""); setSelection({ account, action }); }}>{action === "suspend" ? "Suspend" : "Reactivate"}</Button>}
        {!account.roles.includes("admin") && <Button variant="quiet" onClick={() => setResetTarget(account)}>Reset password</Button>}
        {account.roles.includes("admin") && <small>Administrator protected</small>}{account.status === "deactivated" && <small>Self-deactivated; separate recovery required</small>}
      </div></td></tr>;
    })}</tbody></table></div>}
    {list.result && <Pagination meta={list.result.meta} onPageChange={setPage} />}
    <Button variant="quiet" disabled={list.loading} onClick={list.refresh}>Refresh accounts</Button>
    <ConfirmDialog open={!!selection} title={selection?.action === "reactivate" ? "Reactivate account?" : "Suspend account?"} confirmLabel={selection?.action === "reactivate" ? "Reactivate account" : "Suspend account"} pending={pending} onCancel={() => setSelection(null)} onConfirm={() => void changeStatus()}>
      <p>{selection?.account.fullName} ({selection?.account.email}). {selection?.action === "suspend" ? "Their sessions will be revoked and sign-in blocked." : "They may sign in again; old sessions remain invalid."}</p>{error && <Alert tone="error">{error}</Alert>}
    </ConfirmDialog>
    {resetTarget && <PasswordReset account={resetTarget} close={() => setResetTarget(null)} complete={() => { setResetTarget(null); setNotice("Temporary password reset confirmed. Existing sessions were revoked; the account must change its password at next login."); list.refresh(); }} />}
  </>;
}
