import { test, expect, type Page } from "@playwright/test";

async function login(page: Page, email = "traveler@example.test", returnTo?: string) {
  await page.goto(`/login${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`);
  await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
  await page.getByLabel("Email address", { exact: false }).fill(email);
  await page.getByLabel("Password", { exact: false }).fill("ControlledFixture1");
  const response = page.waitForResponse((response) => response.url().endsWith("/api/auth/login") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  return response;
}

test("external rewrite forwards both Set-Cookie headers with exact security scope; cookies reach API but not pages", async ({ page, context }) => {
  const response = await login(page, "admin@example.test");
  await expect(page).toHaveURL("/admin");
  const headers = (await response.headersArray()).filter((header) => header.name.toLowerCase() === "set-cookie");
  expect(headers).toHaveLength(2);
  for (const header of headers) {
    expect(header.value).toContain("Path=/api"); expect(header.value).toContain("HttpOnly"); expect(header.value).toContain("SameSite=Strict");
  }
  expect(response.headers()["cache-control"]).toBe("no-store");
  const cookies = (await context.cookies()).map(({ name, httpOnly, path, sameSite }) => ({ name, httpOnly, path, sameSite }));
  expect(cookies).toEqual(expect.arrayContaining([
    { name: "giu_session", httpOnly: true, path: "/api", sameSite: "Strict" },
    { name: "giu_refresh", httpOnly: true, path: "/api", sameSite: "Strict" },
  ]));
  expect(await page.evaluate(() => document.cookie)).not.toContain("giu_");
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 });
  await expect(page.getByText("Administration overview", { exact: true })).toBeVisible();
  const documentRequest = page.waitForRequest((request) => request.isNavigationRequest() && new URL(request.url()).pathname === "/admin");
  // Wait for a completed identity response, not a request interrupted by the reload.
  const identityResponse = page.waitForResponse((response) => response.url().endsWith("/api/auth/me") && response.request().method() === "GET");
  await page.reload();
  expect((await (await documentRequest).allHeaders()).cookie ?? "").not.toContain("giu_");
  const identity = await identityResponse;
  expect(identity.status()).toBe(200);
  const apiCookie = (await identity.request().allHeaders()).cookie ?? "";
  expect(apiCookie.includes("giu_session=") && apiCookie.includes("giu_refresh=")).toBe(true);
  await expect(page.getByText("Administration overview", { exact: true })).toBeVisible();
});

test("guest guard preserves exact safe action and does not render private identity", async ({ page }) => {
  await page.goto("/my?tab=bookings#latest");
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/my?tab=bookings#latest");
  await expect(page.getByText("Test Traveler", { exact: true })).toHaveCount(0);
  await page.getByLabel("Email address", { exact: false }).fill("traveler@example.test");
  await page.getByLabel("Password", { exact: false }).fill("ControlledFixture1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/my?tab=bookings#latest");
  await expect(page.getByText("Traveler overview", { exact: true })).toBeVisible();
});

for (const [role, destination] of [["traveler", "/my"], ["admin", "/admin"], ["airline_moderator", "/moderator/airline"], ["hotel_moderator", "/moderator/hotel"]]) {
  test(`${role} lands on its own real role-home shell`, async ({ page }) => {
    await login(page, `${role}@example.test`);
    await expect(page).toHaveURL(destination);
    await expect(page.getByText("Test Traveler", { exact: true })).toBeVisible();
  });
}

test("traveler is denied the administrator shell without any refresh", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL("/my");
  expect((await page.request.get("/api/auth/me")).status()).toBe(200);
  const before = await (await page.request.get("/api/__fixture/stats")).json();
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "This area isn’t available to your account" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Administration navigation" })).toHaveCount(0);
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(before.refresh);
});

test("forced password session goes to restricted notice and cannot see moderator workspace", async ({ page }) => {
  await login(page, "forced@example.test", "/my");
  await expect(page).toHaveURL("/account/password");
  await expect(page.getByRole("heading", { name: "Change your password" })).toBeVisible();
  await page.goto("/moderator/hotel");
  await expect(page).toHaveURL("/account/password");
  await expect(page.getByText("Hotel overview", { exact: true })).toHaveCount(0);
});

test("unsafe return URL falls back to role home", async ({ page }) => {
  await login(page, "traveler@example.test", "//evil.example/path");
  await expect(page).toHaveURL("/my");
});

test("login displays inline validation and backend failure states without retaining passwords", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  for (const [email, message] of [["traveler@example.test", "Invalid email or password."], ["suspended@example.test", "Account suspended"], ["locked@example.test", "Account temporarily locked. After five failed attempts, the server locks the account for 15 minutes. Try again when the lockout ends."]]) {
    await page.getByLabel("Email address", { exact: false }).fill(email);
    await page.getByLabel("Password", { exact: false }).fill("WrongFixture1");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("region", { name: "Sign in to your account" }).getByRole("alert")).toHaveText(message);
    await expect(page.getByLabel("Password", { exact: false })).toHaveValue("");
  }
});

test("concurrent requests across tabs perform one non-overlapping refresh and preserve session", async ({ page, context }) => {
  await login(page);
  await expect(page).toHaveURL("/my");
  const second = await context.newPage();
  await second.goto("/my");
  await expect(second.getByText("Traveler overview", { exact: true })).toBeVisible();
  await page.request.get("/api/__fixture/expire");
  await Promise.all([page, second].map((tab) => tab.evaluate(() => {
    for (let i = 0; i < 4; i++) window.dispatchEvent(new Event("focus"));
  })));
  await expect.poll(async () => (await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(1);
  await expect.poll(async () => (await page.request.get("/api/auth/me")).status()).toBe(200);
  const stats = await (await page.request.get("/api/__fixture/stats")).json();
  expect(stats.maxRefreshActive).toBe(1);
  await expect(page.getByText("Traveler overview", { exact: true })).toBeVisible();
  await expect(second.getByText("Traveler overview", { exact: true })).toBeVisible();
});

test("refresh failure clears cookies and sends private workspace back to login", async ({ page, context }) => {
  await login(page);
  await expect(page).toHaveURL("/my");
  await page.request.get("/api/__fixture/expire?fail=1");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(1);
});

test("confirmed logout clears both cookies and updates the other tab", async ({ page, context }) => {
  await login(page);
  await expect(page).toHaveURL("/my");
  const second = await context.newPage();
  await second.goto("/my");
  await expect(second.getByText("Traveler overview", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Sign out of your account?" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("button", { name: "Sign out", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await dialog.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await expect(second).toHaveURL(/\/login\?returnTo=/);
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
});

test("public/login shells fit mobile and desktop and expose keyboard navigation", async ({ page }, testInfo) => {
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const path of ["/", "/login"]) {
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      if (path === "/") {
        await expect(page.getByRole("banner").getByRole("link", { name: "Sign in", exact: false })).toBeVisible();
        await expect(page.getByRole("heading", { name: "A different place. A different perspective." })).toBeVisible();
      } else {
        await expect(page.getByRole("banner")).toHaveCount(0);
        await expect(page.getByRole("contentinfo")).toHaveCount(0);
        await expect(page.getByRole("button", { name: "Sign in", exact: true })).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await page.screenshot({ path: testInfo.outputPath(`${width}-${path === "/" ? "home" : "login"}.png`), fullPage: true, animations: "disabled" });
    }
  }
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
});

test("travel artwork respects reduced motion and remains visible", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/");
  const postcard = page.locator(".destination-stage");
  await expect(postcard).toBeVisible();
  expect(await postcard.evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  expect(await page.locator(".scene-plane").first().evaluate((element) => getComputedStyle(element).animationName)).toBe("none");
  await expect(page.getByRole("link", { name: "Your journey starts here" })).toBeVisible();
});

test("identity service failure shows recovery, hides private content and does not pretend guest login", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ message: "The service is unavailable." }) }));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "We couldn’t check your session" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Administration navigation" })).toHaveCount(0);
  await expect(page).toHaveURL("/admin");
});

test("unknown server role cannot reveal a private workspace", async ({ page }) => {
  await page.route("**/api/auth/me", (route) => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
    id: "id", fullName: "Unknown", email: "unknown@example.test", phone: null, preferredCurrency: null, status: "active", roles: ["super_admin"],
  }) }));
  await page.goto("/admin");
  await expect(page.getByRole("heading", { name: "We couldn’t check your session" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Administration navigation" })).toHaveCount(0);
});
