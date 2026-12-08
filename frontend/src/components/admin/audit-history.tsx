"use client";

import { useState, type FormEvent } from "react";
import {
  ADMIN_HISTORY_ACTIONS,
  adminHistoryPath,
  parseAdminHistory,
  type AdminHistoryFilters,
  type AdminHistoryRecord,
} from "@/lib/admin/audit-logs";
import { calendarDate, isId } from "@/lib/admin/contracts";
import { useAdminList } from "@/lib/admin/use-admin-list";
import { Button } from "../ui/button";
import { FormField } from "../ui/form-field";
import { Pagination } from "../ui/pagination";
import { Alert } from "../ui/status";
import { AdminHeading, ListState, SelectField, StatusBadge } from "./shared";

const EMPTY_FILTERS: AdminHistoryFilters = {
  action: "",
  actorId: "",
  from: "",
  to: "",
};

function readableAction(action: string): string {
  return action
    .split(/[._-]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function formatUtcTimestamp(value: string): string {
  return new Date(value).toISOString().replace("T", " ").replace(/\.\d{3}Z$/, " UTC");
}

export function AuditHistory() {
  const [filters, setFilters] = useState<AdminHistoryFilters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);
  const [filterError, setFilterError] = useState("");

  const list = useAdminList(
    adminHistoryPath(page, filters),
    parseAdminHistory,
  );

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const form = new FormData(event.currentTarget);
    const next: AdminHistoryFilters = {
      action: String(form.get("action") ?? ""),
      actorId: String(form.get("actorId") ?? "").trim(),
      from: String(form.get("from") ?? ""),
      to: String(form.get("to") ?? ""),
    };

    if (next.actorId && !isId(next.actorId)) {
      setFilterError("Enter a valid 24-character actor ID.");
      return;
    }

    if (
      (next.from && !calendarDate(next.from)) ||
      (next.to && !calendarDate(next.to)) ||
      (next.from && next.to && next.from > next.to)
    ) {
      setFilterError("Use valid UTC dates with From on or before To.");
      return;
    }

    try {
      adminHistoryPath(1, next);
      setFilterError("");
      setFilters(next);
      setPage(1);
    } catch (failure) {
      setFilterError(
        failure instanceof Error
          ? failure.message
          : "The filters could not be applied.",
      );
    }
  }

  function clearFilters() {
    setFilterError("");
    setFilters(EMPTY_FILTERS);
    setPage(1);
  }

  return (
    <>
      <AdminHeading title="Audit history">
        Review committed administrative actions and their delivery status.
        Audit records are read-only and show no raw event payloads.
      </AdminHeading>

      <form
        className="admin-filters"
        aria-label="Audit history filters"
        onSubmit={applyFilters}
        noValidate
      >
        <SelectField label="Action" name="action">
          <option value="">All actions</option>
          {ADMIN_HISTORY_ACTIONS.map((action) => (
            <option key={action} value={action}>
              {readableAction(action)}
            </option>
          ))}
        </SelectField>

        <FormField
          label="Actor user ID"
          name="actorId"
          type="text"
          autoComplete="off"
        />

        <FormField
          label="From UTC date (inclusive)"
          name="from"
          type="date"
        />

        <FormField
          label="To UTC date (inclusive)"
          name="to"
          type="date"
        />

        <Button type="submit">Apply filters</Button>
        <Button type="button" variant="secondary" onClick={clearFilters}>
          Clear filters
        </Button>
      </form>

      {filterError && <Alert tone="error">{filterError}</Alert>}

      <p className="muted">
        Each page shows ten records. “Committed” describes the action;
        delivery status separately shows whether the audit event was processed.
        Dates use UTC.
      </p>

      <ListState
        loading={list.loading}
        error={list.error}
        empty={list.result?.data.length === 0}
        refresh={list.refresh}
      />

      {!!list.result?.data.length && (
        <div
          className="admin-table-scroll"
          role="region"
          aria-label="Audit history results"
          tabIndex={0}
        >
          <table className="admin-table">
            <caption>Audit history — ten records per page</caption>
            <thead>
              <tr>
                <th scope="col">Action</th>
                <th scope="col">Actor</th>
                <th scope="col">Occurred (UTC)</th>
                <th scope="col">Target</th>
                <th scope="col">Outcome</th>
                <th scope="col">Delivery</th>
              </tr>
            </thead>
            <tbody>
              {list.result.data.map((record: AdminHistoryRecord) => (
                <tr key={record.id}>
                  <th scope="row">
                    {readableAction(record.action)}
                    <details>
                      <summary>Event details</summary>
                      <small>
                        Event: {record.id}
                        <br />
                        Correlation: {record.correlationId}
                      </small>
                    </details>
                  </th>
                  <td>{record.actorId}</td>
                  <td>{formatUtcTimestamp(record.occurredAt)}</td>
                  <td>
                    {record.target.type}
                    <span>{record.target.id}</span>
                  </td>
                  <td>
                    <StatusBadge value={record.outcome} />
                  </td>
                  <td>
                    <StatusBadge value={record.deliveryStatus} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {list.result && (
        <Pagination meta={list.result.meta} onPageChange={setPage} />
      )}

      <Button
        variant="quiet"
        disabled={list.loading}
        onClick={list.refresh}
      >
        Refresh audit history
      </Button>
    </>
  );
}