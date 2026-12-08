import { api } from "../api/client";
import type { PageResult } from "../api/contracts";
import { calendarDate, isId, parsePage } from "./contracts";

export const ADMIN_HISTORY_ACTIONS = [
  "account.password_reset",
  "moderator.created",
  "account.suspended",
  "account.reactivated",
  "hotel.deactivated",
  "hotel.reactivated",
  "moderation.report_dismissed",
  "moderation.content_hidden",
  "moderation.content_deleted",
  "hotel.created",
  "hotel.updated",
  "hotel.policies_updated",
  "hotel.image_added",
  "hotel.image_removed",
  "airline.created",
  "airline.updated",
  "airline.policies_updated",
  "flight.created",
  "provider.deactivated",
  "provider.reactivated",
  "flight.updated",
  "flight.cabins_updated",
  "flight.cancelled",
] as const;

export type AdminHistoryAction = (typeof ADMIN_HISTORY_ACTIONS)[number];

export interface AdminHistoryRecord {
  id: string;
  action: AdminHistoryAction;
  actorId: string;
  occurredAt: string;
  correlationId: string;
  target: {
    type:
      | "account"
      | "airline"
      | "flight"
      | "hotel"
      | "report"
      | "post"
      | "comment"
      | "review"
      | "itinerary";
    id: string;
  };
  outcome: "committed";
  deliveryStatus: "pending" | "delivered";
}

export interface AdminHistoryFilters {
  action?: string;
  actorId?: string;
  from?: string;
  to?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseRecord(value: unknown): AdminHistoryRecord {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    value.id.length === 0 ||
    !ADMIN_HISTORY_ACTIONS.some((action) => action === value.action) ||
    !isId(value.actorId) ||
    typeof value.occurredAt !== "string" ||
    !Number.isFinite(Date.parse(value.occurredAt)) ||
    typeof value.correlationId !== "string" ||
    !isRecord(value.target) ||
    ![
      "account",
      "airline",
      "flight",
      "hotel",
      "report",
      "post",
      "comment",
      "review",
      "itinerary",
    ].includes(String(value.target.type)) ||
    typeof value.target.id !== "string" ||
    value.target.id.length === 0 ||
    value.outcome !== "committed" ||
    !["pending", "delivered"].includes(String(value.deliveryStatus))
  ) {
    throw new Error(
      "The service returned unsupported audit history data. Refresh before continuing.",
    );
  }

  return {
    id: value.id,
    action: value.action as AdminHistoryAction,
    actorId: value.actorId,
    occurredAt: value.occurredAt,
    correlationId: value.correlationId,
    target: {
      type: value.target.type as AdminHistoryRecord["target"]["type"],
      id: value.target.id,
    },
    outcome: "committed",
    deliveryStatus: value.deliveryStatus as AdminHistoryRecord["deliveryStatus"],
  };
}

export function parseAdminHistory(value: unknown): PageResult<AdminHistoryRecord> {
  return parsePage(value, parseRecord);
}

export function adminHistoryPath(
  page: number,
  filters: AdminHistoryFilters,
): string {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error("Invalid audit history page.");
  }

  const query = new URLSearchParams({ page: String(page) });

  if (filters.action?.trim()) {
    if (!ADMIN_HISTORY_ACTIONS.some((action) => action === filters.action)) {
      throw new Error("Unsupported audit history action.");
    }
    query.set("action", filters.action);
  }

  if (filters.actorId?.trim()) {
    const actorId = filters.actorId.trim();
    if (!isId(actorId)) throw new Error("Enter a valid actor ID.");
    query.set("actorId", actorId);
  }

  for (const key of ["from", "to"] as const) {
    const date = filters[key]?.trim();
    if (date) {
      if (!calendarDate(date)) throw new Error("Enter a valid UTC date.");
      query.set(key, date);
    }
  }

  if (
    filters.from?.trim() &&
    filters.to?.trim() &&
    filters.from > filters.to
  ) {
    throw new Error("The start date must be before or equal to the end date.");
  }

  return `/admin/audit-logs?${query.toString()}`;
}

export async function fetchAdminHistory(
  page: number,
  filters: AdminHistoryFilters,
  signal?: AbortSignal,
): Promise<PageResult<AdminHistoryRecord>> {
  const value = await api.request<unknown>(adminHistoryPath(page, filters), {
    signal,
  });
  return parseAdminHistory(value);
}