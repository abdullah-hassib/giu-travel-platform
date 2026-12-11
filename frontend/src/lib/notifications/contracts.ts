import type { PageResult } from "@/lib/api/contracts";

export interface Notification {
  id: string;
  eventType: string;
  message: string;
  resourceType: string;
  resourceId: string;
  createdAt: string;
  readAt: string | null;
  isRead: boolean;
}

export type NotificationPage = PageResult<Notification>;

export interface UnreadCount {
  count: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isDateTime(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value))
  );
}

function invalidResponse(): never {
  throw new Error("The service returned an unsupported notification response.");
}

export function parseNotification(value: unknown): Notification {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    !/^[a-f\d]{24}$/i.test(value.id) ||
    typeof value.eventType !== "string" ||
    value.eventType.length > 80 ||
    typeof value.message !== "string" ||
    value.message.length > 500 ||
    typeof value.resourceType !== "string" ||
    value.resourceType.length > 80 ||
    typeof value.resourceId !== "string" ||
    value.resourceId.length > 128 ||
    !isDateTime(value.createdAt) ||
    !(value.readAt === null || isDateTime(value.readAt)) ||
    typeof value.isRead !== "boolean" ||
    value.isRead !== (value.readAt !== null)
  ) {
    return invalidResponse();
  }

  return {
    id: value.id,
    eventType: value.eventType,
    message: value.message,
    resourceType: value.resourceType,
    resourceId: value.resourceId,
    createdAt: value.createdAt,
    readAt: value.readAt,
    isRead: value.isRead,
  };
}

export function parseNotificationPage(value: unknown): NotificationPage {
  if (!isRecord(value) || !Array.isArray(value.data) || !isRecord(value.meta)) {
    return invalidResponse();
  }

  const { page, limit, total, totalPages } = value.meta;

  if (
    !Number.isSafeInteger(page) ||
    (page as number) < 1 ||
    !Number.isSafeInteger(limit) ||
    (limit as number) < 1 ||
    (limit as number) > 100 ||
    !Number.isSafeInteger(total) ||
    (total as number) < 0 ||
    !Number.isSafeInteger(totalPages) ||
    (totalPages as number) !== Math.ceil((total as number) / (limit as number)) ||
    value.data.length > (limit as number)
  ) {
    return invalidResponse();
  }

  return {
    data: value.data.map(parseNotification),
    meta: {
      page: page as number,
      limit: limit as number,
      total: total as number,
      totalPages: totalPages as number,
    },
  };
}

export function parseUnreadCount(value: unknown): UnreadCount {
  if (
    !isRecord(value) ||
    !Number.isSafeInteger(value.count) ||
    (value.count as number) < 0
  ) {
    return invalidResponse();
  }

  return { count: value.count as number };
}