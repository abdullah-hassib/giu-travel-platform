import { api } from "@/lib/api/client";
import {
  parseNotification,
  parseNotificationPage,
  parseUnreadCount,
  type Notification,
  type NotificationPage,
  type UnreadCount,
} from "./contracts";

interface NotificationQuery {
  page?: number;
  limit?: number;
  unreadOnly?: boolean;
  signal?: AbortSignal;
}

export async function fetchUnreadCount(
  signal?: AbortSignal,
): Promise<UnreadCount> {
  const response = await api.request<unknown>("/notifications/unread-count", {
    signal,
  });

  return parseUnreadCount(response);
}

export async function fetchNotifications({
  page = 1,
  limit = 20,
  unreadOnly = false,
  signal,
}: NotificationQuery = {}): Promise<NotificationPage> {
  if (!Number.isSafeInteger(page) || page < 1) {
    throw new Error("Page must be a positive whole number.");
  }

  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
    throw new Error("Page size must be between 1 and 100.");
  }

  const query = new URLSearchParams({
    page: String(page),
    limit: String(limit),
    unreadOnly: String(unreadOnly),
  });

  const response = await api.request<unknown>(`/notifications?${query}`, {
    signal,
  });

  return parseNotificationPage(response);
}

export async function markNotificationRead(
  id: string,
): Promise<Notification> {
  if (!/^[a-f\d]{24}$/i.test(id)) {
    throw new Error("Invalid notification ID.");
  }

  const response = await api.request<unknown>(`/notifications/${id}/read`, {
    method: "PATCH",
  });

  return parseNotification(response);
}