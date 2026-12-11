import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

const stripeScript = readFileSync("tests/stripe-script-fixture.js", "utf8");
const bookingId = "507f1f77bcf86cd799439101";
async function seed(page: Page, type = "hotel", scenario = "normal") {
  const result = await (await page.request.post("/api/__checkout/seed", { data: { type, id: bookingId, scenario } })).json() as { paymentId: string; refundId: string };
  await page.route("https://js.stripe.com/**", (route) => route.fulfill({ contentType: "application/javascript", body: stripeScript }));
  await page.route("**/api/__checkout/current", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ paymentId: result.paymentId }) }));
  return result;
}
async function login(page: Page, email = "traveler@example.test", password = "ControlledFixture1") {
  await page.goto("/login");
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(email.startsWith("admin") ? "/admin" : "/my");
}
async function open(page: Page, type = "hotel", scenario = "normal") {
  const ids = await seed(page, type, scenario); await login(page);
  await page.goto(`/checkout/${type}/${bookingId}?returnTo=%2Fmy%3Ftab%3Dbookings`);
  return ids;
}
async function initiate(page: Page) {
  const consent = page.getByRole("checkbox", { name: /^I accept/ });
  await consent.check(); await page.getByRole("button", { name: "Continue to secure payment" }).click();
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toBeEnabled();
}

for (const type of ["flight", "hotel"]) test(`${type} accepts real-shaped policies and waits for synthetic backend settlement after client success`, async ({ page }) => {
  const ids = await open(page, type);
  await expect(page.getByRole("heading", { name: "Review your booking policies" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Continue to secure payment" })).toBeDisabled();
  await expect(page.getByText(type === "hotel" ? "14:00 (hotel local time)" : "Economy · segment outbound", { exact: true })).toBeVisible();
  const accepted = page.waitForRequest((request) => request.url().endsWith("/accept-policies"));
  const created = page.waitForRequest((request) => request.url().endsWith("/api/payments") && request.method() === "POST");
  await initiate(page);
  expect((await accepted).postDataJSON()).toEqual({ accepted: true, policyToken: "a".repeat(64) });
  expect((await created).postDataJSON()).toEqual({ bookingType: type, bookingId });
  await page.getByRole("button", { name: "Pay with Stripe (test mode)" }).click();
  await expect(page.getByRole("button", { name: /Submitting payment|Pay with Stripe/ })).toHaveCount(0);
  await expect(page.getByText("Awaiting backend confirmation", { exact: true })).toBeVisible();
  await expect(page.getByText("Booking confirmed by the backend", { exact: true })).toHaveCount(0);
  await page.request.post("/api/__checkout/settle", { data: { paymentId: ids.paymentId } });
  await page.getByRole("button", { name: "Refresh status" }).click();
  await expect(page.getByText("Booking confirmed by the backend", { exact: true })).toBeVisible();
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
  expect(page.url()).not.toContain("secret");
});

test("Stripe-hosted Element load failures show a safe error and prevent card submission", async ({ page }) => {
  await seed(page, "hotel");
  await login(page);
  await page.goto(`/checkout/hotel/${bookingId}?stripeLoadError=1`);
  await page.getByRole("checkbox", { name: /^I accept/ }).check();
  await page.getByRole("button", { name: "Continue to secure payment" }).click();
  await expect(page.getByText("Stripe's secure card fields could not load.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toBeDisabled();
  const stats = await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json();
  expect(stats.confirm).toBe(0);
});

test("stale acceptance returns 409 and requires fresh review and an unchecked consent", async ({ page }) => {
  await open(page, "hotel", "stale");
  await page.getByRole("checkbox", { name: /^I accept/ }).check();
  await page.getByRole("button", { name: "Continue to secure payment" }).click();
  const conflict = page.getByRole("alert").filter({ hasText: "Booking or policies changed; review them again" });
  await expect(conflict).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).not.toBeChecked();
  await page.getByRole("button", { name: "Refresh status" }).click(); await expect(conflict).not.toBeVisible();
  const accepted = page.waitForRequest((request) => request.url().endsWith("/accept-policies"));
  await initiate(page); expect((await accepted).postDataJSON().policyToken).toBe("b".repeat(64));
});
test("expired holds cannot initialize or retry a payment", async ({ page }) => {
  await open(page, "flight", "expired");
  await expect(page.getByText("The hold has expired", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue to secure payment" })).toHaveCount(0);
  const stats = await (await page.request.get(`/api/__checkout/stats?key=flight:${bookingId}`)).json();
  expect(stats.create).toBe(0); expect(stats.retry).toBe(0);
});
test("decline is recoverable through backend retry on the same payment", async ({ page }) => {
  const ids = await open(page, "hotel", "decline"); await initiate(page);
  await page.getByRole("button", { name: "Pay with Stripe (test mode)" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Stripe declined this payment" })).toBeVisible();
  await page.getByRole("button", { name: "Reconcile and retry payment" }).click();
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toBeEnabled();
  await page.getByRole("button", { name: "Pay with Stripe (test mode)" }).click();
  await expect(page.getByRole("button", { name: /Submitting payment|Pay with Stripe/ })).toHaveCount(0);
  await page.request.post("/api/__checkout/settle", { data: { paymentId: ids.paymentId } });
  await page.getByRole("button", { name: "Refresh status" }).click();
  await expect(page.getByText("Booking confirmed by the backend", { exact: true })).toBeVisible();
  expect((await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json()).retry).toBe(1);
});
test("double clicks cannot create or submit twice; a reload safely reuses the backend payment", async ({ page }) => {
  const ids = await open(page);
  await page.getByRole("checkbox", { name: /^I accept/ }).check();
  await page.getByRole("button", { name: "Continue to secure payment" }).evaluate((button) => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toBeEnabled();
  expect((await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json()).create).toBe(1);
  await page.reload();
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).not.toBeChecked();
  await initiate(page);
  await page.getByRole("button", { name: "Pay with Stripe (test mode)" }).evaluate((button) => { (button as HTMLButtonElement).click(); (button as HTMLButtonElement).click(); });
  await expect(page.getByText("Awaiting backend confirmation", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /Submitting payment|Pay with Stripe/ })).toHaveCount(0);
  const stats = await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json(); expect(stats.confirm).toBe(1);
  await expect(page.getByRole("link", { name: "Open payment status" })).toHaveAttribute("href", `/payments/${ids.paymentId}`);
});
for (const scenario of ["null-secret", "processing", "action", "network"]) test(`${scenario} does not invent confirmation or blindly resubmit`, async ({ page }) => {
  await open(page, "hotel", scenario);
  await page.getByRole("checkbox", { name: /^I accept/ }).check(); await page.getByRole("button", { name: "Continue to secure payment" }).click();
  if (scenario === "action" || scenario === "network") {
    await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toBeEnabled();
    await page.getByRole("button", { name: "Pay with Stripe (test mode)" }).click();
    await expect(page.getByRole("button", { name: /Submitting payment|Pay with Stripe/ })).toHaveCount(0);
  }
  await expect(page.getByText("Awaiting backend confirmation", { exact: true })).toBeVisible();
  await expect(page.getByText("Booking confirmed by the backend", { exact: true })).toHaveCount(0);
  if (scenario === "null-secret" || scenario === "processing") await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toHaveCount(0);
});
for (const scenario of ["foreign", "unavailable"]) test(`${scenario} booking shows safe denial/recovery without payment controls`, async ({ page }) => {
  await open(page, "hotel", scenario);
  await expect(page.getByRole("heading", { name: "Checkout is unavailable" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).toHaveCount(0);
});
test("guests return safely to checkout and other roles cannot access it", async ({ page }) => {
  await seed(page); await page.goto(`/checkout/hotel/${bookingId}`);
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(`/checkout/hotel/${bookingId}`);
  await login(page, "admin@example.test"); await page.goto(`/checkout/hotel/${bookingId}`);
  await expect(page.getByRole("heading", { name: "This area isn’t available to your account" })).toBeVisible();
});
test("bad route parameters are rejected; external return links fall back internally", async ({ page }) => {
  for (const path of ["/checkout/car/507f1f77bcf86cd799439101", "/checkout/flight/not-an-id", "/payments/not-an-id", "/refunds/not-an-id"]) {
    await page.goto(path); await expect(page.getByRole("heading", { name: "A little off the map" })).toBeVisible();
  }
  await open(page); await page.goto(`/checkout/hotel/${bookingId}?returnTo=https://evil.example`);
  await expect(page.getByRole("link", { name: "Back to your journey" })).toHaveAttribute("href", "/my");
});
for (const status of ["Pending", "Refunded", "Failed"]) test(`owner refund status renders ${status} with amount and reason`, async ({ page }) => {
  const ids = await open(page);
  await page.request.post("/api/__checkout/refund", { data: { id: ids.refundId, status, reason: "late_payment" } });
  await page.goto(`/refunds/${ids.refundId}`);
  await expect(page.getByRole("heading", { level: 1, name: "Refund status", exact: true })).toBeVisible();
  await expect(page.getByText(status, { exact: true })).toBeVisible();
  await expect(page.getByText("Payment received after expiry", { exact: true })).toBeVisible();
  await expect(page.getByText("$120.00 USD", { exact: true })).toBeVisible();
});
test("owner payment screen refetches booking settlement and shows refund links", async ({ page }) => {
  const ids = await open(page); await initiate(page);
  await page.request.post("/api/__checkout/settle", { data: { paymentId: ids.paymentId } });
  await page.request.post("/api/__checkout/refund", { data: { id: ids.refundId, status: "Pending" } });
  await page.goto(`/payments/${ids.paymentId}`);
  await expect(page.getByText("Booking confirmed by the backend", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /\$120.00 USD/ })).toHaveAttribute("href", `/refunds/${ids.refundId}`);
});
test("checkout and secure controls fit mobile and tablet", async ({ page }, testInfo) => {
  await open(page, "flight");
  for (const width of [320, 375, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expect(page.getByRole("heading", { name: "Review your booking policies" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${width}-checkout.png`), fullPage: true, animations: "disabled" });
  }
});

test("payment/refund denials do not display private details or refresh on 403", async ({ page }) => {
  const ids = await open(page); await initiate(page);
  await page.route(`**/api/payments/${ids.paymentId}`, (route) => route.fulfill({ status: 404, contentType: "application/json", body: '{"message":"Payment not found"}' }));
  await page.goto(`/payments/${ids.paymentId}`);
  await expect(page.getByRole("heading", { name: "Payment status is unavailable" })).toBeVisible();
  const before = await (await page.request.get("/api/__fixture/stats")).json();
  await page.route(`**/api/refunds/${ids.refundId}`, (route) => route.fulfill({ status: 403, contentType: "application/json", body: '{"message":"Forbidden"}' }));
  await page.goto(`/refunds/${ids.refundId}`);
  await expect(page.getByRole("heading", { name: "Refund status is unavailable" })).toBeVisible();
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(before.refresh);
  await expect(page.getByText("$120.00 USD", { exact: true })).toHaveCount(0);
});

test("expired access during checkout refreshes once without duplicating policy acceptance or payment creation", async ({ page }) => {
  await open(page);
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).toBeVisible();
  expect((await page.request.get("/api/__fixture/expire")).status()).toBe(204);
  // Expiring a fixture session resets its refresh counters.
  const before = await (await page.request.get("/api/__fixture/stats")).json();
  await initiate(page);
  const after = await (await page.request.get("/api/__fixture/stats")).json();
  expect(after.refresh - before.refresh).toBe(1);
  const counts = await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json();
  expect(counts).toMatchObject({ accept: 1, create: 1, retry: 0, confirm: 0 });
  await expect(page.getByRole("heading", { name: "Review & pay" })).toBeVisible();
});

test("H2 password-change 204 revokes open checkout across tabs and requires fresh consent after login", async ({ page, context }) => {
  await seed(page);
  const email = "checkout-password-integration@example.test";
  await login(page, email);
  await page.goto(`/checkout/hotel/${bookingId}`);
  await initiate(page);
  const passwordTab = await context.newPage();
  await passwordTab.goto("/account/password");
  await passwordTab.getByLabel(/^Current password/).fill("ControlledFixture1");
  await passwordTab.getByLabel(/^New password/).fill("CheckoutChangedPassword2");
  await passwordTab.getByLabel(/^Confirm new password/).fill("CheckoutChangedPassword2");
  const changed = passwordTab.waitForResponse((response) => response.url().endsWith("/api/auth/change-password"));
  await passwordTab.getByRole("button", { name: "Change password", exact: true }).click();
  expect((await changed).status()).toBe(204);
  await expect(passwordTab).toHaveURL("/login?reason=password-changed");
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toHaveCount(0);
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
  await login(page, email, "CheckoutChangedPassword2");
  await page.goto(`/checkout/hotel/${bookingId}`);
  await expect(page.getByRole("checkbox", { name: /^I accept/ })).not.toBeChecked();
  await expect(page.getByRole("button", { name: "Continue to secure payment" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Pay with Stripe (test mode)" })).toHaveCount(0);
  const counts = await (await page.request.get(`/api/__checkout/stats?key=hotel:${bookingId}`)).json();
  expect(counts).toMatchObject({ accept: 1, create: 1, retry: 0, confirm: 0 });
});
