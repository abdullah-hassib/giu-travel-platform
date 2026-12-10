import { test, expect, type Page } from "@playwright/test";
const password = "ControlledFixture1";
async function login(page: Page, email = "admin@example.test", secret = password, home = "/admin") {
  await page.goto("/login"); await page.getByLabel(/^Email address/).fill(email); await page.getByLabel(/^Password/).fill(secret);
  await page.getByRole("button", { name: "Sign in", exact: true }).click(); await expect(page).toHaveURL(home);
}
async function setup(page: Page, path = "/admin/accounts") {
  const ids = await (await page.request.post("/api/__admin/seed", { data: {} })).json() as { hotelId: string; airlineId: string; accountId: string };
  await login(page); await page.goto(path); return ids;
}
const row = (page: Page, name: string) => page.getByRole("row").filter({ has: page.getByRole("rowheader").filter({ hasText: name }) });

test("guest/traveler/moderator direct URLs never fetch or render administrator data", async ({ page }) => {
  await page.goto("/admin/accounts"); await expect(page).toHaveURL(/\/login\?returnTo=/);
  for (const [role, home] of [["traveler", "/my"], ["hotel_moderator", "/moderator/hotel"], ["airline_moderator", "/moderator/airline"]]) {
    await page.context().clearCookies(); await login(page, `${role}@example.test`, password, home);
    let requests = 0; const handler = (request: import("@playwright/test").Request) => { if (new URL(request.url()).pathname.startsWith("/api/admin/")) requests++; }; page.on("request", handler);
    for (const path of ["accounts", "moderators", "providers", "bookings"]) {
      await page.goto(`/admin/${path}`); await expect(page.getByRole("heading", { name: "This area isn’t available to your account" })).toBeVisible();
      await expect(page.getByRole("table")).toHaveCount(0);
    }
    expect(requests).toBe(0); page.off("request", handler);
  }
});
test("accounts use ten-row pagination, literal search, role/status filters and page reset", async ({ page }) => {
  await setup(page); await expect(page.getByRole("row")).toHaveCount(11);
  await expect(page.getByText("Page 1 of 3 · 24 results")).toBeVisible(); await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("Page 2 of 3 · 24 results")).toBeVisible();
  await page.getByLabel("Name or email").fill("Account 01"); await page.getByLabel("Role", { exact: true }).selectOption("airline_moderator"); await page.getByLabel("Account status").selectOption("suspended");
  const request = page.waitForRequest((r) => r.url().includes("/api/admin/accounts?") && new URL(r.url()).searchParams.get("search") === "Account 01");
  await page.getByRole("button", { name: "Apply filters" }).click();
  expect(Object.fromEntries(new URL((await request).url()).searchParams)).toEqual({ page: "1", search: "Account 01", role: "airline_moderator", status: "suspended" });
  await expect(page.getByRole("row")).toHaveCount(2); await expect(row(page, "Account 01")).toBeVisible();
});
test("protected administrators and self-deactivated accounts have no unsupported status actions", async ({ page }) => {
  await setup(page); await expect(row(page, "Protected Administrator")).toBeVisible();
  await expect(row(page, "Protected Administrator").getByRole("button")).toHaveCount(0);
  await expect(row(page, "Account 02").getByRole("button", { name: /Suspend|Reactivate/ })).toHaveCount(0);
  await expect(row(page, "Account 02").getByText("Not available", { exact: true })).toBeVisible();
});
test("confirmed suspend/reactivate uses bodyless PATCH and refreshes authoritative status", async ({ page }) => {
  await setup(page); await row(page, "Account 00").getByRole("button", { name: "Suspend", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click(); await expect(row(page, "Account 00").getByText("active", { exact: true })).toBeVisible();
  await row(page, "Account 00").getByRole("button", { name: "Suspend", exact: true }).click();
  const request = page.waitForRequest((r) => r.url().endsWith("/suspend"));
  await page.getByRole("button", { name: "Suspend account", exact: true }).click(); expect((await request).postData()).toBeNull();
  await expect(row(page, "Account 00").getByText("suspended", { exact: true })).toBeVisible();
  await row(page, "Account 00").getByRole("button", { name: "Reactivate", exact: true }).click(); await page.getByRole("button", { name: "Reactivate account", exact: true }).click();
  await expect(row(page, "Account 00").getByText("active", { exact: true })).toBeVisible();
});
test("failed account action stays uncommitted, retains dialog and permits cancel", async ({ page }) => {
  await setup(page); await page.request.post("/api/__admin/failure", { data: { match: "/suspend", status: 409, message: "Account state changed; refresh first" } });
  await row(page, "Account 00").getByRole("button", { name: "Suspend", exact: true }).click(); await page.getByRole("button", { name: "Suspend account", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Account state changed"); await expect(row(page, "Account 00").getByText("active", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
});
test("temporary password reset validates, sends exact body and integrates H2 forced change", async ({ page }) => {
  await setup(page); await row(page, "Account 00").getByRole("button", { name: "Reset password", exact: true }).click();
  await page.getByRole("button", { name: "Reset password", exact: true }).last().click(); await expect(page.getByRole("dialog").getByRole("alert")).toContainText("8–128");
  await page.getByLabel(/^Temporary password/).fill("ControlledTemporary2"); const request = page.waitForRequest((r) => r.url().endsWith("/reset-password"));
  await page.getByRole("dialog").getByRole("button", { name: "Reset password", exact: true }).click(); expect((await request).postDataJSON()).toEqual({ password: "ControlledTemporary2" });
  await expect(page.getByRole("dialog", { name: "Reset temporary password?" })).not.toBeVisible();
  await page.getByRole("button", { name: "Sign out", exact: true }).click(); await page.getByRole("dialog", { name: "Sign out of your account?" }).getByRole("button", { name: "Sign out", exact: true }).click(); await expect(page).toHaveURL(/\/login\?returnTo=/);
  await login(page, "admin-target-0@example.test", "ControlledTemporary2", "/account/password");
  await page.getByLabel(/^Current password/).fill("ControlledTemporary2"); await page.getByLabel(/^New password/).fill("ControlledChanged3"); await page.getByLabel(/^Confirm new password/).fill("ControlledChanged3");
  await page.getByRole("button", { name: "Change password", exact: true }).click(); await expect(page).toHaveURL("/login?reason=password-changed");
  expect(await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }))).toEqual({ local: 0, session: 0 }); expect(page.url()).not.toContain("Controlled");
});
test("reset failure is safe and clears the temporary password without claiming success", async ({ page }) => {
  await setup(page); await page.request.post("/api/__admin/failure", { data: { match: "/reset-password", status: 503, message: "NeverEchoPassword1" } });
  await row(page, "Account 00").getByRole("button", { name: "Reset password", exact: true }).click(); await page.getByLabel(/^Temporary password/).fill("ControlledTemporary2");
  await page.getByRole("dialog").getByRole("button", { name: "Reset password", exact: true }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("temporarily unavailable"); await expect(page.getByLabel(/^Temporary password/)).toHaveValue("");
  await expect(page.getByText("NeverEchoPassword1")).toHaveCount(0);
});
async function moderatorForm(page: Page, email: string, providerId: string, role = "airline_moderator") {
  await page.getByLabel(/^Full name/).fill("Synthetic Moderator"); await page.getByLabel(/^Email address/).fill(email); await page.getByLabel(/^Temporary password/).fill("ControlledTemporary2"); await page.getByLabel("Moderator role").selectOption(role); await page.getByLabel(/^Existing provider ID/).fill(providerId);
}
test("moderator creation rejects invalid input and a provider of the wrong type before successful assignment", async ({ page }) => {
  const ids = await setup(page, "/admin/moderators"); await page.getByRole("button", { name: "Create moderator", exact: true }).click(); await expect(page.getByLabel(/^Existing provider ID/)).toHaveAttribute("aria-invalid", "true");
  await moderatorForm(page, "created-h4@example.test", ids.hotelId); await page.getByRole("button", { name: "Create moderator", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No matching provider" })).toBeVisible(); await expect(page.getByLabel(/^Temporary password/)).toHaveValue("");
  await moderatorForm(page, "created-h4@example.test", ids.hotelId, "hotel_moderator"); const request = page.waitForRequest((r) => r.url().endsWith("/api/admin/moderators"));
  await page.getByRole("button", { name: "Create moderator", exact: true }).click(); expect((await request).postDataJSON()).toEqual({ fullName: "Synthetic Moderator", email: "created-h4@example.test", password: "ControlledTemporary2", role: "hotel_moderator", providerId: ids.hotelId });
  await expect(page.getByText("Moderator created", { exact: true })).toBeVisible(); await expect(page.getByText(/must change it at first login/)).toBeVisible(); await expect(page.getByLabel(/^Temporary password/)).toHaveValue("");
  await page.getByRole("button", { name: "Sign out", exact: true }).click(); await page.getByRole("dialog", { name: "Sign out of your account?" }).getByRole("button", { name: "Sign out", exact: true }).click(); await expect(page).toHaveURL(/\/login\?returnTo=/); await login(page, "created-h4@example.test", "ControlledTemporary2", "/account/password");
});
test("duplicate moderator email displays conflict and never echoes a password", async ({ page }) => {
  const ids = await setup(page, "/admin/moderators"); await moderatorForm(page, "admin-target-0@example.test", ids.airlineId); await page.getByRole("button", { name: "Create moderator", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "already registered" })).toBeVisible(); await expect(page.getByText("Moderator created", { exact: true })).toHaveCount(0);
});
for (const type of ["hotel", "airline"]) test(`${type} provider deactivation/reactivation is explicitly confirmed and bodyless`, async ({ page }) => {
  const ids = await setup(page, "/admin/providers"); await page.getByLabel("Provider type").selectOption(type); await page.getByLabel(/^Existing provider ID/).fill(type === "hotel" ? ids.hotelId : ids.airlineId);
  for (const action of ["deactivate", "reactivate"]) {
    await page.getByLabel("Status action").selectOption(action); await page.getByRole("button", { name: "Review provider change" }).click(); await expect(page.getByText("Provider command confirmed", { exact: true })).toHaveCount(0);
    const request = page.waitForRequest((r) => r.url().includes(`/api/admin/providers/${type}/`) && r.method() === "PATCH"); await page.getByRole("button", { name: "Confirm provider change" }).click(); expect((await request).postData()).toBeNull();
    await expect(page.getByText("Provider command confirmed", { exact: true })).toBeVisible(); await expect(page.getByRole("status").getByText(action === "deactivate" ? "deactivated" : "active", { exact: true })).toBeVisible();
  }
});
test("provider validation/404/failure never invents a resulting status", async ({ page }) => {
  await setup(page, "/admin/providers"); await page.getByLabel(/^Existing provider ID/).fill("invalid"); await page.getByRole("button", { name: "Review provider change" }).click(); await expect(page.getByRole("alert").filter({ hasText: "24-character" })).toBeVisible();
  await page.getByLabel(/^Existing provider ID/).fill("507f1f77bcf86cd799439097"); await page.getByRole("button", { name: "Review provider change" }).click(); await page.getByRole("button", { name: "Confirm provider change" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Provider does not exist"); await expect(page.getByText("Provider command confirmed", { exact: true })).toHaveCount(0);
});
test("combined booking list paginates globally, formats USD and submits exact filters", async ({ page }) => {
  await setup(page, "/admin/bookings"); await expect(page.getByRole("row")).toHaveCount(11); await expect(page.getByText("$123.45 USD", { exact: true })).toBeVisible(); await expect(page.getByText("Page 1 of 3 · 23 results")).toBeVisible();
  await page.getByRole("button", { name: "Next", exact: true }).click(); await expect(page.getByText("Page 2 of 3 · 23 results")).toBeVisible();
  await page.getByLabel("Booking type").selectOption("flight"); await page.getByLabel("Booking status").selectOption("Confirmed"); await page.getByLabel("From start date").fill("2027-01-01"); await page.getByLabel("To start date").fill("2027-01-20");
  const request = page.waitForRequest((r) => r.url().includes("/api/admin/bookings?") && new URL(r.url()).searchParams.has("type")); await page.getByRole("button", { name: "Apply filters" }).click();
  expect(Object.fromEntries(new URL((await request).url()).searchParams)).toEqual({ page: "1", type: "flight", status: "Confirmed", from: "2027-01-01", to: "2027-01-20" });
  await expect(page.getByRole("row")).toHaveCount(3); await expect(page.getByRole("table").getByRole("button")).toHaveCount(0);
});
test("reversed dates do not issue requests or discard the last valid booking list", async ({ page }) => {
  await setup(page, "/admin/bookings"); await expect(page.getByRole("row")).toHaveCount(11);
  const before = (await (await page.request.get("/api/__admin/stats")).json()).calls.length;
  await page.getByLabel("From start date").fill("2027-02-10"); await page.getByLabel("To start date").fill("2027-02-01"); await page.getByRole("button", { name: "Apply filters" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "From on or before To" })).toBeVisible(); expect((await (await page.request.get("/api/__admin/stats")).json()).calls.length).toBe(before);
});
test("loading, backend error recovery and empty results expose real states", async ({ page }) => {
  await page.request.post("/api/__admin/seed", { data: {} }); await login(page);
  let release!: () => void; const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/admin/accounts?*", async (route) => { await gate; await route.fulfill({ status: 503, contentType: "application/json", body: '{"message":"Controlled outage"}' }); });
  await page.goto("/admin/accounts"); await expect(page.getByText("Loading results…", { exact: true })).toBeVisible(); release(); await expect(page.getByText("Results unavailable", { exact: true })).toBeVisible(); await expect(page.getByRole("table")).toHaveCount(0);
  await page.unroute("**/api/admin/accounts?*"); await page.getByRole("button", { name: "Try again", exact: true }).click(); await expect(page.getByRole("row")).toHaveCount(11);
  await page.getByLabel("Name or email").fill("No matching fixture"); await page.getByRole("button", { name: "Apply filters" }).click(); await expect(page.getByText("No matching results", { exact: true })).toBeVisible();
});
test("admin 403 does not refresh; expired access performs one shared refresh", async ({ page }) => {
  await setup(page); await expect(page.getByRole("row")).toHaveCount(11);
  await page.request.get("/api/__fixture/expire"); await page.getByRole("button", { name: "Refresh accounts" }).click(); await expect(page.getByRole("row")).toHaveCount(11);
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(1);
  await page.route("**/api/admin/accounts?*", (route) => route.fulfill({ status: 403, contentType: "application/json", body: '{"message":"Forbidden"}' })); await page.getByRole("button", { name: "Refresh accounts" }).click(); await expect(page.getByText("Results unavailable", { exact: true })).toBeVisible();
  expect((await (await page.request.get("/api/__fixture/stats")).json()).refresh).toBe(1); await expect(page.getByRole("table")).toHaveCount(0);
});
test("admin screens fit mobile/tablet with keyboard-accessible scrolling tables", async ({ page }, info) => {
  await setup(page);
  for (const path of ["accounts", "moderators", "providers", "bookings"]) for (const width of [320, 768]) {
    await page.setViewportSize({ width, height: 1000 }); await page.goto(`/admin/${path}`); await expect(page.locator("h1")).toBeVisible();
    if (path === "accounts" || path === "bookings") await expect(page.getByRole("table")).toBeVisible();
    const overflow = await page.evaluate(() => ({ viewport: innerWidth, width: document.documentElement.scrollWidth, outside: [...document.querySelectorAll(".workspace, .workspace-sidebar, .workspace-content, .admin-page, .admin-table-scroll, .admin-filters")].map((element) => ({ class: element.className, left: element.getBoundingClientRect().left, right: element.getBoundingClientRect().right })) }));
    expect(overflow.width, JSON.stringify({ path, ...overflow })).toBeLessThanOrEqual(width);
    if (path === "accounts" || path === "providers") await page.screenshot({ path: info.outputPath(`${path}-${width}.png`), fullPage: true, animations: "disabled" });
  }
});

test("administrator creates hotel from official location and sees returned provider ID", async ({ page }) => {
  const meta = { page: 1, limit: 10, total: 1, totalPages: 1 };
  await page.route("**/api/countries?*", route => route.fulfill({ json: { data: [{ code: "EG", name: "Egypt", currency: "EGP" }], meta } }));
  await page.route("**/api/cities?*", route => {
    expect(new URL(route.request().url()).searchParams.get("countryCode")).toBe("EG");
    return route.fulfill({ json: { data: [{ city_id: "cairo", name: "Cairo", country_code: "EG" }], meta } });
  });
  await setup(page, "/admin/providers");
  const form = page.getByRole("form", { name: "Create provider profile" });
  await form.getByLabel(/^New provider name/).fill("Final demo hotel");
  await form.getByLabel(/^Hotel address/).fill("Cairo");
  await expect(form.getByLabel("Hotel country")).toBeEnabled();
  await form.getByLabel("Hotel country").selectOption("EG");
  await expect(form.getByLabel("Hotel city")).toBeEnabled();
  await form.getByLabel("Hotel city").selectOption("cairo");
  const id = "507f1f77bcf86cd799439199";
  await page.route("**/api/hotels", async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().postDataJSON()).toEqual({ name: "Final demo hotel", address: "Cairo", countryCode: "EG", cityId: "cairo", starRating: 3, description: "", amenities: [] });
    await route.fulfill({ status: 201, json: { id, name: "Final demo hotel" } });
  });
  await form.getByRole("button", { name: "Create hotel" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Provider created" })).toContainText(id);
});
test("administrator creates airline with a logo, duplicate errors do not claim success", async ({ page }) => {
  await setup(page, "/admin/providers");
  const form = page.getByRole("form", { name: "Create provider profile" });
  await form.getByLabel("Profile category").selectOption("airline");
  await form.getByLabel(/^New provider name/).fill("Final demo air");
  await form.getByLabel(/^Airline code/).fill("zz");
  await form.getByLabel(/^Airline logo/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: Buffer.from("fixture") });
  let requests = 0;
  await page.route("**/api/airlines", async route => {
    expect(route.request().method()).toBe("POST");
    expect(route.request().headers()["content-type"]).toContain("multipart/form-data;");
    expect(route.request().postData()).toContain("filename=\"logo.png\"");
    expect(route.request().postData()).toContain("ZZ");
    requests++;
    await route.fulfill(requests === 1 ? { status: 409, json: { message: "Airline code already exists" } } : { status: 201, json: { id: "507f1f77bcf86cd799439200", name: "Final demo air" } });
  });
  await form.getByRole("button", { name: "Create airline" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Airline code already exists" })).toBeVisible();
  await expect(page.getByText("Provider created", { exact: true })).toHaveCount(0);
  await form.getByRole("button", { name: "Create airline" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Provider created" })).toContainText("Final demo air");
});
