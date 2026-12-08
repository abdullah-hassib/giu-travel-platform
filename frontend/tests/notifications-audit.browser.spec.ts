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
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(page.getByLabel("Action", { exact: true })).toHaveValue("");
  await expect(page.getByLabel("Actor user ID")).toHaveValue("");
  await expect(page.getByLabel("From UTC date (inclusive)")).toHaveValue("");
  await expect(page.getByLabel("To UTC date (inclusive)")).toHaveValue("");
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
  await page.setViewportSize({ width: 320, height: 800 });
  await bell.click();

  await expect(
    page.getByRole("heading", { name: "Recent notifications" }),
  ).toBeVisible();
  await expect(page.getByText(notifications[0].message).first()).toBeVisible();
  const previewBounds = await page.locator("#notification-preview").boundingBox();
  expect(previewBounds).not.toBeNull();
  expect(previewBounds!.x).toBeGreaterThanOrEqual(0);
  expect(previewBounds!.x + previewBounds!.width).toBeLessThanOrEqual(320);
  await page.keyboard.press("Escape");

  await expect(
    page.getByRole("list", { name: "Your notifications" }).getByRole("link", { name: "Open details" }).first(),
  ).toHaveAttribute("href", `/refunds/${refundId}`);

  const inbox = page.getByRole("list", { name: "Your notifications" });
  await expect(inbox.getByRole("link", { name: "Open details" }).last()).toHaveAttribute("href", `/my/flight-bookings/${secondResourceId}`);

  await inbox.getByRole("button", { name: "Mark as read" }).first().click();

  await expect(bell).toHaveAttribute("aria-label", "Notifications, 1 unread");
  await expect(inbox.getByText("Read", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Unread only" }).click();
  await expect(inbox.getByText(notifications[1].message)).toBeVisible();
  await expect(inbox.getByText(notifications[0].message)).toHaveCount(0);
});
test("marking the final unread item on page two returns to the previous page", async ({ page }) => {
  let remaining = 21;
  await page.route("**/api/notifications/unread-count", (route) => route.fulfill({ json: { count: remaining } }));
  await page.route(/\/api\/notifications(?:\?.*)?$/, async (route) => {
    const query = new URL(route.request().url()).searchParams;
    const current = Number(query.get("page") ?? "1");
    const limit = Number(query.get("limit") ?? "20");
    const rows = Array.from({ length: remaining }, (_, i) => ({
      id: (i+1).toString(16).padStart(24, "0"), eventType: "booking.confirmed",
      message: `Notification ${i+1}`, resourceType: "hotel-booking",
      resourceId: refundId, createdAt: eventTime, readAt: null, isRead: false,
    }));
    await route.fulfill({ json: {data: rows.slice((current-1)*limit, current*limit), meta: { page: current, limit, total: remaining, totalPages: Math.ceil(remaining/limit) }} });
  });
  await page.route(/\/api\/notifications\/[^/]+\/read$/, async (route) => {
    const id = new URL(route.request().url()).pathname.split("/")[3];
    remaining = 20;
    await route.fulfill({ json: { id, eventType: "booking.confirmed", message: "Notification 21", resourceType: "hotel-booking", resourceId: refundId, createdAt: eventTime, readAt: eventTime, isRead: true } });
  });
  await login(page, "traveler@example.test", "/my");
  await page.goto("/notifications");
  await page.getByRole("button", { name: "Unread only" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 2 · 21 results")).toBeVisible();
  await page.getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByText("Page 1 of 1 · 20 results")).toBeVisible();
  await expect(page.getByRole("list", { name: "Your notifications" }).getByText("Notification 1", { exact: true })).toBeVisible();
});

test("guest and traveler cannot request admin audit history", async ({ page }) => {
  const privateRequests: string[] = [];
  page.on("request", (request) => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/api/notifications") || path === "/api/admin/audit-logs") privateRequests.push(path);
  });
  await page.goto("/notifications");
  await expect(page).toHaveURL(/\/login/);
  expect(privateRequests).toEqual([]);
  await page.route("**/api/notifications/unread-count", (route) => route.fulfill({ json: { count: 0 } }));
  await login(page, "traveler@example.test", "/my");
  await page.goto("/admin/audit");
  await expect(page.getByText("This area isn’t available to your account")).toBeVisible();
  expect(privateRequests).not.toContain("/api/admin/audit-logs");
});

test("the inbox clears private notification content when another tab switches identity", async ({ page, context }) => {
  let switched = false;
  await page.route("**/api/notifications/unread-count", (route) => route.fulfill({ json: { count: 1 } }));
  await page.route(/\/api\/notifications(?:\?.*)?$/, (route) =>
    route.fulfill({ json: { data: [{ id: refundId, eventType: "booking.confirmed",
      message: switched ? "Second account notification" : "First account private notification",
      resourceType: "hotel-booking", resourceId: refundId, createdAt: eventTime, readAt: null, isRead: false }],
      meta: { page: 1, limit: 20, total: 1, totalPages: 1 } } }));
  await login(page, "first-identity@example.test", "/my");
  await page.goto("/notifications");
  await expect(page.getByText("First account private notification", { exact: true })).toBeVisible();
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("link", { name: "My workspace" })).toBeVisible();
  expect((await second.request.post("/api/auth/login", { data: { email: "second-identity@example.test", password: "ControlledFixture1" } })).status()).toBe(200);
  switched = true;
  await second.evaluate(() => { const channel = new BroadcastChannel("giu-session-events"); channel.postMessage("changed"); channel.close(); });
  await expect(page.getByText("Second account notification", { exact: true })).toBeVisible();
  await expect(page.getByText("First account private notification", { exact: true })).toHaveCount(0);
});
