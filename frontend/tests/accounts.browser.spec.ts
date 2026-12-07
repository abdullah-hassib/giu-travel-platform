import { test, expect, type Page } from "@playwright/test";

const initialPassword = "ControlledFixture1";
async function signIn(page: Page, email: string, password = initialPassword, destination = "/my") {
  await page.goto("/login");
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(destination);
}
async function registration(page: Page, email: string) {
  await page.goto("/register?returnTo=%2Fmy%3Ftab%3Dbookings");
  await page.getByLabel(/^Full name/).fill("New Traveler");
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill("NewRegistration1");
  await page.getByLabel(/^Confirm password/).fill("NewRegistration1");
  await page.getByLabel("I accept the terms and privacy policy.").check();
}
async function passwords(page: Page, current: string, next = "NewAccountPassword2") {
  await page.getByLabel(/^Current password/).fill(current);
  await page.getByLabel(/^New password/).fill(next);
  await page.getByLabel(/^Confirm new password/).fill(next);
}
async function openAccount(page: Page, email: string) {
  await signIn(page, email);
  await page.goto("/account");
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Test Traveler");
  await expect(page.getByLabel("Preferred currency")).toBeEnabled();
}

test("registration sends only real DTO fields, does not sign in and preserves safe return", async ({ page, context }) => {
  await registration(page, "new-register@example.test");
  const response = page.waitForResponse((res) => res.url().endsWith("/api/auth/register"));
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  const result = await response;
  expect(result.status()).toBe(201);
  expect(Object.keys(result.request().postDataJSON()).sort()).toEqual(["email", "fullName", "password", "termsAccepted"]);
  expect(result.request().postDataJSON().termsAccepted).toBe(true);
  await expect(page.getByText("Account created", { exact: true })).toBeVisible();
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
  await page.getByRole("link", { name: "Continue to sign in" }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/my?tab=bookings");
  await page.getByLabel(/^Email address/).fill("new-register@example.test");
  await page.getByLabel(/^Password/).fill("NewRegistration1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL("/my?tab=bookings");
});
test("invalid registration is stopped with field-level errors and no network mutation", async ({ page }) => {
  await registration(page, "not-an-email");
  await page.getByLabel(/^Full name/).fill("A");
  await page.getByLabel(/^Password/).fill("short");
  await page.getByLabel(/^Confirm password/).fill("different");
  await page.getByLabel("I accept the terms and privacy policy.").uncheck();
  let writes = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/auth/register")) writes++; });
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  for (const label of [/^Full name/, /^Email address/, /^Password/, /^Confirm password/]) await expect(page.getByLabel(label)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Accept the terms and privacy policy to register.")).toBeVisible();
  expect(writes).toBe(0);
});
test("duplicate registration displays actual backend error and preserves non-secret input", async ({ page }) => {
  await registration(page, "duplicate@example.test");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Email is already registered" })).toBeVisible();
  await expect(page.getByLabel(/^Email address/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/^Full name/)).toHaveValue("New Traveler");
  await expect(page.getByLabel(/^Password/)).toHaveValue("");
  await expect(page.getByLabel(/^Confirm password/)).toHaveValue("");
});
test("registration service failure cannot invent success or leave credentials populated", async ({ page }) => {
  await registration(page, "failed-registration@example.test");
  await page.route("**/api/auth/register", (route) => route.fulfill({ status: 503, contentType: "application/json", body: '{"message":"Registration unavailable"}' }));
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Registration unavailable" })).toBeVisible();
  await expect(page.getByText("Account created", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel(/^Password/)).toHaveValue("");
});
test("five server-rejected attempts produce server lockout; correct password cannot bypass it", async ({ page }) => {
  await page.goto("/login");
  for (let attempt = 1; attempt <= 5; attempt++) {
    await page.getByLabel(/^Email address/).fill("five-failures@example.test");
    await page.getByLabel(/^Password/).fill("WrongPassword1");
    const response = page.waitForResponse((res) => res.url().endsWith("/api/auth/login"));
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    expect((await response).status()).toBe(attempt === 5 ? 429 : 401);
  }
  await expect(page.getByRole("alert").filter({ hasText: "15 minutes" })).toBeVisible();
  await page.getByLabel(/^Password/).fill(initialPassword);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Account temporarily locked" })).toBeVisible();
  await expect(page).toHaveURL("/login");
});
test("forced moderator changes password, loses all sessions and signs in with the new credential", async ({ page, context }) => {
  const email = "hotel_moderator@forced-workflow.test";
  await signIn(page, email, initialPassword, "/account/password");
  expect((await page.request.get("/api/users/me")).status()).toBe(403);
  const second = await context.newPage();
  await second.goto("/account/password");
  await expect(second.getByRole("heading", { name: "Change your password" })).toBeVisible();
  await passwords(page, initialPassword);
  const response = page.waitForResponse((res) => res.url().endsWith("/api/auth/change-password"));
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  expect((await response).status()).toBe(204);
  await expect(page).toHaveURL("/login?reason=password-changed");
  await expect(page.getByText("Password changed. Sign in again with your new password.")).toBeVisible();
  await expect(second).toHaveURL(/\/login\?returnTo=/);
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
  await signIn(page, email, "NewAccountPassword2", "/moderator/hotel");
  expect((await (await page.request.get("/api/auth/me")).json()).mustChangePassword).toBe(false);
});
test("temporary-password reuse and mismatched confirmation never submit a change", async ({ page }) => {
  await signIn(page, "airline_moderator@forced-validation.test", initialPassword, "/account/password");
  let writes = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/auth/change-password")) writes++; });
  await passwords(page, initialPassword, initialPassword);
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByText("Choose a password different from the temporary password.")).toBeVisible();
  await passwords(page, initialPassword);
  await page.getByLabel(/^Confirm new password/).fill("DifferentPassword1");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByText("Passwords must match.")).toBeVisible(); expect(writes).toBe(0);
});
test("wrong current password 401 stays a form error without rotating or losing valid session", async ({ page }) => {
  await signIn(page, "wrong-current@example.test");
  await page.goto("/account/password");
  await expect(page.getByLabel(/^Current password/)).toBeVisible();
  const before = await (await page.request.get("/api/__fixture/stats")).json();
  await passwords(page, "WrongCurrent1");
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  await expect(page.getByLabel(/^Current password/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("alert").filter({ hasText: "Current password is incorrect" })).toBeVisible();
  expect((await page.request.get("/api/auth/me")).status()).toBe(200);
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(before.refresh);
  await expect(page).toHaveURL("/account/password");
});
test("expired access is refreshed at identity preflight before changing a password", async ({ page }) => {
  await signIn(page, "expired-change@example.test"); await page.goto("/account/password");
  await passwords(page, initialPassword);
  await page.request.get("/api/__fixture/expire");
  const rotation = page.waitForResponse((response) => response.url().endsWith("/api/auth/refresh") && response.status() === 200);
  await page.getByRole("button", { name: "Change password", exact: true }).click();
  expect((await rotation).status()).toBe(200);
  await expect(page).toHaveURL("/login?reason=password-changed");
  // A new document's guest bootstrap can also send a failing refresh with no cookies.
  // The successful rotation above specifically proves preflight restored expired access.
});
test("profile saves API-backed currency/name/phone, reloads persisted state and clears phone with null", async ({ page }) => {
  await openAccount(page, "profile-save@example.test");
  await page.getByLabel(/^Full name/).fill("Updated Traveler");
  await page.getByLabel(/^Phone number/).fill("+201001234567");
  await page.getByLabel("Preferred currency").selectOption("EUR");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible();
  expect(await (await page.request.get("/api/auth/me")).json()).toMatchObject({ fullName: "Updated Traveler", phone: "+201001234567", preferredCurrency: "EUR" });
  await page.reload();
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Updated Traveler");
  await expect(page.getByLabel("Preferred currency")).toHaveValue("EUR");
  await page.getByLabel(/^Phone number/).fill("");
  const response = page.waitForResponse((res) => res.url().endsWith("/api/users/me") && res.request().method() === "PATCH");
  await page.getByRole("button", { name: "Save changes" }).click();
  expect((await response).request().postDataJSON()).toEqual({ phone: null });
  await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible();
});
test("invalid profile fields block mutation and server validation preserves valid edits", async ({ page }) => {
  await openAccount(page, "profile-invalid@example.test");
  await page.getByLabel(/^Full name/).fill("A"); await page.getByLabel(/^Phone number/).fill("123");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByLabel(/^Full name/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/^Phone number/)).toHaveAttribute("aria-invalid", "true");
  await page.getByLabel(/^Full name/).fill("Keep My Edit"); await page.getByLabel(/^Phone number/).fill("+201001234567");
  await page.route("**/api/users/me", (route) => route.request().method() === "PATCH" ? route.fulfill({ status: 400, contentType: "application/json", body: '{"message":["phone must be a valid phone number"]}' }) : route.continue());
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByLabel(/^Phone number/)).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Keep My Edit");
  expect((await (await page.request.get("/api/auth/me")).json()).fullName).toBe("Test Traveler");
});

test("unsupported currency cannot submit; authoritative currency rejection preserves the edit", async ({ page }) => {
  await openAccount(page, "invalid-currency@example.test");
  let patches = 0;
  page.on("request", (request) => { if (request.url().endsWith("/api/users/me") && request.method() === "PATCH") patches++; });
  await page.getByLabel("Preferred currency").evaluate((element) => {
    const option = document.createElement("option"); option.value = "ZZZ"; option.text = "Injected unsupported value"; element.appendChild(option);
  });
  await page.getByLabel("Preferred currency").selectOption("ZZZ");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByLabel("Preferred currency")).toHaveAttribute("aria-invalid", "true");
  expect(patches).toBe(0);
  await page.getByLabel("Preferred currency").selectOption("EUR");
  await page.route("**/api/users/me", (route) => route.request().method() === "PATCH" ? route.fulfill({ status: 400, contentType: "application/json", body: '{"message":["preferredCurrency must be a supported currency"]}' }) : route.continue());
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "preferredCurrency must be a supported currency" })).toBeVisible();
  await expect(page.getByLabel("Preferred currency")).toHaveValue("EUR");
  expect((await (await page.request.get("/api/auth/me")).json()).preferredCurrency).toBeNull();
});

test("sign-in from another tab discards the previous identity's profile draft", async ({ page, context }) => {
  await openAccount(page, "first-identity@example.test");
  await page.getByLabel(/^Full name/).fill("Private Unsaved Draft");
  await page.getByLabel(/^Phone number/).fill("+201001234567");
  const second = await context.newPage();
  await second.goto("/");
  await expect(second.getByRole("link", { name: "My workspace" })).toBeVisible();
  // An already-authenticated login page intentionally redirects. Establish a
  // synthetic account switch through the same endpoint, then its normal signal.
  expect((await second.request.post("/api/auth/login", { data: { email: "second-identity@example.test", password: initialPassword } })).status()).toBe(200);
  await second.evaluate(() => { const channel = new BroadcastChannel("giu-session-events"); channel.postMessage("changed"); channel.close(); });
  await expect(page).toHaveURL("/account");
  await expect(page.getByText("second-identity@example.test", { exact: true })).toBeVisible();
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Test Traveler");
  await expect(page.getByLabel(/^Phone number/)).toHaveValue("");
});
for (const mode of ["empty", "failure"]) test(`currency ${mode} state preserves other profile editing`, async ({ page }) => {
  await page.route("**/api/currencies?*", (route) => route.fulfill({ status: mode === "empty" ? 200 : 503, contentType: "application/json",
    body: mode === "empty" ? '{"data":[],"meta":{"page":1,"limit":10,"total":0,"totalPages":0}}' : '{"message":"Currencies unavailable"}' }));
  await signIn(page, `currency-${mode}@example.test`); await page.goto("/account");
  await expect(page.getByLabel(/^Full name/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Retry currencies" })).toBeVisible();
  await expect(page.getByLabel("Preferred currency")).toBeDisabled();
  await page.getByLabel(/^Full name/).fill("Still Editable"); await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.", { exact: true })).toBeVisible();
});
test("deactivation 409 preserves account, cookies, dialog recovery and unsaved input", async ({ page }) => {
  await openAccount(page, "booked@example.test");
  await page.getByLabel(/^Full name/).fill("Unsaved Name");
  await page.getByRole("button", { name: "Deactivate account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Deactivate your account?" });
  await dialog.getByRole("button", { name: "Deactivate account", exact: true }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Cancel upcoming Confirmed bookings before deactivating your account");
  expect((await page.request.get("/api/auth/me")).status()).toBe(200);
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByLabel(/^Full name/)).toHaveValue("Unsaved Name");
});
test("confirmed deactivation clears both cookies and returns to public content", async ({ page, context }) => {
  await openAccount(page, "deactivate@example.test");
  await page.getByRole("button", { name: "Deactivate account", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Deactivate your account?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await dialog.getByRole("button", { name: "Deactivate account", exact: true }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("banner").getByRole("link", { name: "Sign in", exact: false })).toBeVisible();
  expect((await context.cookies()).filter((cookie) => cookie.name.startsWith("giu_"))).toHaveLength(0);
  expect((await page.request.get("/api/auth/me")).status()).toBe(401);
});
test("profile 403 shows denial without refresh and lost account session returns to login", async ({ page }) => {
  await openAccount(page, "profile-denied@example.test");
  const before = await (await page.request.get("/api/__fixture/stats")).json();
  await page.route("**/api/users/me", (route) => route.request().method() === "PATCH" ? route.fulfill({ status: 403, contentType: "application/json", body: '{"message":"Profile changes forbidden"}' }) : route.continue());
  await page.getByLabel(/^Full name/).fill("Denied Update"); await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Profile changes forbidden" })).toBeVisible();
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(before.refresh);
  await page.request.post("/api/auth/logout"); await page.reload();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Faccount/);
});
test("account forms fit phones/tablets; synthetic screenshots contain no real accounts", async ({ page }, testInfo) => {
  for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 1000 }); await page.goto("/register");
    await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath(`${width}-register.png`), fullPage: true, animations: "disabled" });
  }
  await openAccount(page, "responsive-profile@example.test");
  await page.setViewportSize({ width: 320, height: 1000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: testInfo.outputPath("320-profile.png"), fullPage: true, animations: "disabled" });
});
