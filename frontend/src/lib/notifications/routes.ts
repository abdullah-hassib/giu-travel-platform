import type { Notification } from "./contracts";

export function notificationHref(notification: Notification): string | null {
  const isObjectId = /^[a-f\d]{24}$/i.test(notification.resourceId);

  if (notification.resourceType === "refund" && isObjectId) {
    return `/refunds/${notification.resourceId.toLowerCase()}`;
  }

  if (notification.resourceType === "flight-booking" && isObjectId) {
    return `/my/flight-bookings/${notification.resourceId.toLowerCase()}`;
  }

  if (notification.resourceType === "hotel-booking" && isObjectId) {
    return `/my/hotel-bookings/${notification.resourceId.toLowerCase()}`;
  }

  return null;
}