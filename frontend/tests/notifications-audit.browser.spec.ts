import { test, expect, type Page } from "@playwright/test";

const actorId = "507f1f77bcf86cd799439011";
const refundId = "507f1f77bcf86cd799439012";
const secondNotificationId = "507f1f77bcf86cd799439013";
const secondResourceId = "507f1f77bcf86cd799439014";
const eventTime = "2026-12-08T12:00:00.000Z";

async function login(page: Page, email: string, home: string) {
  await page.goto("/login");
  await page.getByLabel("Email address", { exact: false }).fill(email);
  await page.getByLabel("Password", { exact: false }).fill("ControlledFixture1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(home);
}

test("admin audit page shows committed and delivery status, filters, and pagination", async ({
  page,
}) => {
  await page.route("**/api/notifications/unread-count", (route) =>
    route.fulfill({ json: { count: 0 } }),
  );

  const records = Array.from({ length: 11 }, (_, index) => ({
    id: `event-${index + 1}`,
    action: "hotel.updated",
    actorId,
    occurredAt: eventTime,
    correlationId: `correlation-${index + 1}`,
    target: { type: "hotel", id: refundId },
    outcome: "committed",
    deliveryStatus: index === 0 ? "pending" : "delivered",
  }));

  await page.route(/\/api\/admin\/audit-logs(?:\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const currentPage = Number(url.searchParams.get("page") ?? "1");
    const start = (currentPage - 1) * 10;

    await route.fulfill({
      json: {
        data: records.slice(start, start + 10),
        meta: { page: currentPage, limit: 10, total: records.length, totalPages: 2 },
      },
    });
  });

  await login(page, "admin@example.test", "/admin");
  await page.goto("/admin/audit");

  await expect(
    page.getByRole("heading", { name: "Audit history", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Page 1 of 2 · 11 results")).toBeVisible();
  await expect(page.getByText("committed", { exact: true }).first()).toBeVisible();
  await expect(page.getByText("pending", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(11);

  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2 · 11 results")).toBeVisible();
  await expect(page.getByRole("row")).toHaveCount(2);

  await page.getByLabel("Action", { exact: true }).selectOption("hotel.updated");
  await page.getByLabel("Actor user ID").fill(actorId);
  await page.getByLabel("From UTC date (inclusive)").fill("2026-12-01");
  await page.getByLabel("To UTC date (inclusive)").fill("2026-12-08");

  const request = page.waitForRequest((item) => {
    const url = new URL(item.url());
    return url.pathname === "/api/admin/audit-logs" && url.searchParams.has("action");
  });

  await page.getByRole("button", { name: "Apply filters" }).click();

  const query = new URL((await request).url()).searchParams;
  expect(Object.fromEntries(query)).toEqual({
    page: "1",
    action: "hotel.updated",
    actorId,
    from: "2026-12-01",
    to: "2026-12-08",
  });
  await expect(page.getByText("Page 1 of 2 · 11 results")).toBeVisible();
});

test("notifications preview, unread count, safe links, and mark-read update", async ({
  page,
}) => {
  let firstNotificationRead = false;

  const notifications = [
    {
      id: refundId,
      eventType: "refund.status_changed",
      message: "Your refund status changed.",
      resourceType: "refund",
      resourceId: refundId,
      createdAt: eventTime,
    },
    {
      id: secondNotificationId,
      eventType: "booking.cancelled",
      message: "Your flight booking was cancelled.",
      resourceType: "flight-booking",
      resourceId: secondResourceId,
      createdAt: eventTime,
    },
  ];

  function notificationState(notification: (typeof notifications)[number]) {
    const isRead = notification.id === refundId && firstNotificationRead;
    return {
      ...notification,
      readAt: isRead ? "2026-12-08T13:00:00.000Z" : null,
      isRead,
    };
  }

  await page.route("**/api/notifications/unread-count", (route) =>
    route.fulfill({
      json: { count: firstNotificationRead ? 1 : 2 },
    }),
  );

  await page.route(/\/api\/notifications(?:\?.*)?$/, async (route) => {
    const url = new URL(route.request().url());
    const limit = Number(url.searchParams.get("limit") ?? "20");
    const currentPage = Number(url.searchParams.get("page") ?? "1");
    const unreadOnly = url.searchParams.get("unreadOnly") === "true";

    const rows = notifications
      .map(notificationState)
      .filter((notification) => !unreadOnly || !notification.isRead);
    const start = (currentPage - 1) * limit;

    await route.fulfill({
      json: {
        data: rows.slice(start, start + limit),
        meta: {
          page: currentPage,
          limit,
          total: rows.length,
          totalPages: Math.ceil(rows.length / limit),
        },
      },
    });
  });

  await page.route(
    /\/api\/notifications\/[^/]+\/read(?:\?.*)?$/,
    async (route) => {
      firstNotificationRead = true;
      await route.fulfill({
        json: notificationState(notifications[0]),
      });
    },
  );

  await login(page, "traveler@example.test", "/my");
  await page.goto("/notifications");

  const bell = page.locator("details.notification-disclosure > summary");
  await expect(bell).toHaveAttribute("aria-label", "Notifications, 2 unread");
  await bell.click();

  await expect(
    page.getByRole("heading", { name: "Recent notifications" }),
  ).toBeVisible();
  await expect(page.getByText(notifications[0].message).first()).toBeVisible();

  await expect(
    page.getByRole("link", { name: "Open details" }).first(),
  ).toHaveAttribute("href", `/refunds/${refundId}`);

  const inbox = page.getByRole("list", { name: "Your notifications" });
  await expect(inbox.getByText("Details unavailable")).toBeVisible();

  await inbox.getByRole("button", { name: "Mark as read" }).first().click();

  await expect(bell).toHaveAttribute("aria-label", "Notifications, 1 unread");
  await expect(inbox.getByText("Read", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Unread only" }).click();
  await expect(inbox.getByText(notifications[1].message)).toBeVisible();
  await expect(inbox.getByText(notifications[0].message)).toHaveCount(0);
});