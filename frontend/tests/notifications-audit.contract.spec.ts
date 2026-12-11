import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import {
  ADMIN_HISTORY_ACTIONS,
  adminHistoryPath,
  parseAdminHistory,
} from "../src/lib/admin/audit-logs";
import {
  parseNotification,
  parseNotificationPage,
  parseUnreadCount,
} from "../src/lib/notifications/contracts";
import { notificationHref } from "../src/lib/notifications/routes";

const id = "507f1f77bcf86cd799439011";

const notification = {
  id,
  eventType: "refund.status_changed",
  message: "Your booking refund is complete.",
  resourceType: "refund",
  resourceId: id,
  createdAt: "2026-12-08T12:00:00.000Z",
  readAt: null,
  isRead: false,
};

const auditRecord = {
  id: "event-123",
  action: "hotel.updated",
  actorId: id,
  occurredAt: "2026-12-08T12:00:00.000Z",
  correlationId: "correlation-123",
  target: { type: "hotel", id },
  outcome: "committed",
  deliveryStatus: "pending",
};

test("notification parsers accept valid data and discard undocumented fields", () => {
  expect(
    parseNotification({ ...notification, privateExtra: "discard this" }),
  ).toEqual(notification);

  expect(
    parseNotificationPage({
      data: [notification],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }).data,
  ).toEqual([notification]);

  expect(parseUnreadCount({ count: 3 })).toEqual({ count: 3 });
});

test("notification parsers reject inconsistent or invalid responses", () => {
  expect(() => parseNotification({ ...notification, id: "bad-id" })).toThrow();
  expect(() =>
    parseNotification({ ...notification, isRead: true }),
  ).toThrow();
  expect(() =>
    parseNotificationPage({
      data: [notification],
      meta: { page: 1, limit: 20, total: 1, totalPages: 2 },
    }),
  ).toThrow();
  expect(() => parseUnreadCount({ count: -1 })).toThrow();
});

test("notification links only use supported internal booking and refund routes", () => {
  expect(notificationHref(notification)).toBe(`/refunds/${id}`);
  expect(
    notificationHref({ ...notification, resourceType: "flight-booking" }),
  ).toBe(`/my/flight-bookings/${id}`);
  expect(notificationHref({ ...notification, resourceType: "hotel-booking" })).toBe(`/my/hotel-bookings/${id}`);
  expect(notificationHref({ ...notification, resourceType: "hotel-booking", resourceId: "not-an-id" })).toBeNull();
  expect(
    notificationHref({ ...notification, resourceId: "not-an-id" }),
  ).toBeNull();
});

test("audit parser accepts committed records and keeps delivery status separate", () => {
  const page = parseAdminHistory({
    data: [auditRecord],
    meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
  });

  expect(page.data[0]).toEqual(auditRecord);
  expect(page.meta.limit).toBe(10);

  expect(() =>
    parseAdminHistory({
      data: [{ ...auditRecord, outcome: "pending" }],
      meta: { page: 1, limit: 10, total: 1, totalPages: 1 },
    }),
  ).toThrow();
});

test("audit filters encode valid values and reject invalid filters", () => {
  const path = adminHistoryPath(2, {
    action: "hotel.updated",
    actorId: ` ${id} `,
    from: "2026-12-01",
    to: "2026-12-08",
  });
  const query = new URL(path, "https://contract.invalid").searchParams;

  expect(Object.fromEntries(query)).toEqual({
    page: "2",
    action: "hotel.updated",
    actorId: id,
    from: "2026-12-01",
    to: "2026-12-08",
  });

  expect(() => adminHistoryPath(0, {})).toThrow();
  expect(() => adminHistoryPath(1, { actorId: "invalid" })).toThrow();
  expect(() => adminHistoryPath(1, { action: "unsupported.action" })).toThrow();
  expect(() =>
    adminHistoryPath(1, { from: "2026-12-09", to: "2026-12-08" }),
  ).toThrow();
});

test("frontend audit filters use action names supported by the backend", () => {
  const backendDto = readFileSync(
    "../backend/src/modules/administration/dto/admin-history.dto.ts",
    "utf8",
  );

  for (const action of ADMIN_HISTORY_ACTIONS) {
    expect(backendDto).toContain(`'${action}'`);
  }
});