import type { Notification } from "./contracts";

export function notificationHref(notification: Notification): string | null {
  const isObjectId = /^[a-f\d]{24}$/i.test(notification.resourceId);

  if (notification.resourceType === "refund" && isObjectId) {
    return `/refunds/${notification.resourceId.toLowerCase()}`;
  }

  return null;
}