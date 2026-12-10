import { test, expect, type Page } from "@playwright/test";

// MK M2 blog, community and moderation journeys against tests/mk-fixture.mjs.
const AUTHOR = "507f1f77bcf86cd7994390a1";
type Seed = { postIds: string[]; reportId: string };

async function login(page: Page, email: string, home: string) {
  await page.goto("/login");
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill("ControlledFixture1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(home);
}
async function seed(page: Page): Promise<Seed> { return (await page.request.post("/api/__mk/seed", { data: {} })).json(); }

test("guests read published posts and author pages, never drafts; search uses the real query names (demo 4)", async ({ page }) => {
  const ids = await seed(page);
  await page.goto("/blog");
  await expect(page.getByRole("link", { name: "Three slow days in Cairo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Night train notes" })).toBeVisible();
  await expect(page.getByText("Unfinished draft about Luxor")).toHaveCount(0);

  const search = page.waitForRequest((r) => r.url().includes("/api/posts?") && r.url().includes("search="));
  await page.getByLabel("Search titles, tags or authors").fill("train");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  expect(Object.fromEntries(new URL((await search).url()).searchParams)).toEqual({ page: "1", search: "train" });
  await expect(page.getByRole("link", { name: "Three slow days in Cairo" })).toHaveCount(0);
  await page.getByRole("button", { name: "Clear search" }).click();
  await page.getByRole("link", { name: "#food" }).first().click();
  await expect(page).toHaveURL("/blog?tag=food");
  await expect(page.getByRole("link", { name: "Night train notes" })).toHaveCount(0);

  await page.goto(`/blog/${ids.postIds[0]}`);
  await expect(page.getByRole("heading", { level: 1, name: "Three slow days in Cairo" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Sign in to like" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Sign in to join/ })).toBeVisible();
  await expect(page.getByRole("form", { name: "New comment" })).toHaveCount(0);
  await page.getByRole("link", { name: "Amira Writer" }).click();
  await expect(page).toHaveURL(`/authors/${AUTHOR}`);
  await expect(page.getByRole("heading", { level: 1, name: "Amira Writer" })).toBeVisible();
  await expect(page.getByText("2 stories")).toBeVisible();
  await expect(page.getByText("Unfinished draft about Luxor")).toHaveCount(0);

  await page.goto(`/blog/${ids.postIds[2]}`); // the draft, by URL
  await expect(page.getByRole("heading", { name: "This story isn’t available" })).toBeVisible();
});

test("a traveler likes and unlikes from server counts, manages only their own comments and reports once (demo 4)", async ({ page }) => {
  await login(page, "mk-reader@example.test", "/my");
  const ids = await seed(page);
  await page.goto(`/blog/${ids.postIds[0]}`);
  const like = page.getByRole("button", { name: /Like · 0/ });
  await like.click();
  await expect(page.getByRole("button", { name: /Liked · 1/ })).toHaveAttribute("aria-pressed", "true");
  await page.reload(); // the liked state comes from GET /posts/:id/like, not memory
  await page.getByRole("button", { name: /Liked · 1/ }).click();
  await expect(page.getByRole("button", { name: /Like · 0/ })).toHaveAttribute("aria-pressed", "false");

  const rami = page.getByRole("listitem").filter({ hasText: "Saving this for my trip!" });
  await expect(rami.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await expect(rami.getByRole("button", { name: "Report comment" })).toBeVisible();

  await page.getByRole("button", { name: "Post comment" }).click();
  await expect(page.getByText("Write something first.")).toBeVisible();
  await page.getByLabel("Add a comment").fill("Great tips, thank you.");
  await page.getByRole("button", { name: "Post comment" }).click();
  // Only the signed-in author's own comment offers Edit/Delete.
  await expect(page.getByRole("button", { name: "Edit", exact: true })).toHaveCount(1);
  await page.getByRole("listitem").filter({ hasText: "Great tips, thank you." }).getByRole("button", { name: "Edit", exact: true }).click();
  const editing = page.getByRole("form", { name: "Edit comment" });
  await editing.getByLabel("Edit your comment").fill("Great tips, saved for March.");
  await editing.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Great tips, saved for March.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Comments (2)" })).toBeVisible();

  await page.getByRole("button", { name: "Report post" }).click();
  await page.getByRole("dialog").getByLabel("Reason").fill("Copied from another site");
  const report = page.waitForRequest((r) => r.url().endsWith("/api/reports"));
  await page.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
  expect((await report).postDataJSON()).toEqual({ targetType: "post", targetId: ids.postIds[0], reason: "Copied from another site" });
  await expect(page.getByText("Reported. An administrator will review it.")).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Report post" }).click();
  await page.getByRole("dialog").getByLabel("Reason").fill("Again");
  await page.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
  await expect(page.getByText("You have already reported this.")).toBeVisible();

  await page.getByRole("listitem").filter({ hasText: "Great tips, saved for March." }).getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Great tips, saved for March.")).toHaveCount(0);
});

test("an author drafts privately, survives a failed save, uploads images, publishes and deletes (BLG-01/03/04/10)", async ({ page }) => {
  await login(page, "mk-author@example.test", "/my");
  const ids = await seed(page);
  await page.getByRole("link", { name: "My journal posts" }).click();
  await expect(page.getByRole("heading", { name: "Private notes before Berlin" })).toBeVisible();
  await page.getByRole("link", { name: "Write a new story" }).click();

  await page.getByLabel("Title").fill("Berlin by bicycle");
  await page.getByLabel("Story").fill("We rented two old bikes.\n\nThe canal paths did the rest.");
  await page.getByLabel("Tags").fill("a, b, c, d, e, f");
  await expect(page.getByText("● Unsaved changes")).toBeVisible();
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText("Use at most 5 tags.")).toBeVisible();
  await page.getByLabel("Tags").fill("Berlin, Cycling");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page).toHaveURL(/\/blog\/editor\/[a-f\d]{24}$/);
  const postId = page.url().split("/").at(-1)!;
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  expect((await page.request.get(`/api/posts/${postId}`)).status()).toBe(404); // a draft is not public

  await page.getByLabel(/Add an image/).setInputFiles({ name: "notes.txt", mimeType: "image/png", buffer: Buffer.from("not an image") });
  await expect(page.getByText("Only actual JPG and PNG image files are supported.")).toBeVisible();
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=", "base64");
  await page.getByLabel(/Add an image/).setInputFiles({ name: "canal.png", mimeType: "image/png", buffer: png });
  await expect(page.getByRole("img", { name: "Post image 1" })).toBeVisible();

  await page.route(`**/api/posts/${postId}`, (route) => route.request().method() === "PATCH"
    ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ statusCode: 500, message: "Controlled outage" }) })
    : route.fallback());
  await page.getByLabel("Title").fill("Berlin by bicycle, slowly");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Controlled outage" })).toBeVisible();
  await expect(page.getByLabel("Title")).toHaveValue("Berlin by bicycle, slowly");
  await expect(page.getByText("● Unsaved changes")).toBeVisible();
  await page.unroute(`**/api/posts/${postId}`);

  await page.getByLabel("Status").selectOption("published");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Saved and published.")).toBeVisible();
  await page.goto("/blog");
  await expect(page.getByRole("link", { name: "Berlin by bicycle, slowly" })).toBeVisible();

  await page.goto(`/blog/editor/${ids.postIds[0]}`); // someone else's post
  await expect(page.getByRole("heading", { name: "This post can’t be edited" })).toBeVisible();

  await page.goto("/blog/manage");
  await page.getByRole("button", { name: "Delete Berlin by bicycle, slowly" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete post" }).click();
  await expect(page.getByText("was deleted with its comments")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Berlin by bicycle, slowly" })).toHaveCount(0);
});

test("an admin hides reported content and the post really disappears; travelers cannot open the queue (demo 5)", async ({ page }) => {
  await login(page, "mk-visitor@example.test", "/my");
  const ids = await seed(page);
  await page.goto("/admin/reports");
  await expect(page.getByRole("heading", { name: "This area isn’t available to your account" })).toBeVisible();
  await page.context().clearCookies();

  await login(page, "admin@mk.example", "/admin");
  await page.goto("/admin/reports");
  const row = page.getByRole("row").filter({ hasText: "Night train notes" });
  await expect(row).toContainText("Advertising in the text");
  await row.getByRole("button", { name: "Hide content" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Readers will no longer see it");
  const patch = page.waitForRequest((r) => r.url().endsWith(`/api/admin/reports/${ids.reportId}`));
  await dialog.getByRole("button", { name: "Hide content" }).click();
  expect((await patch).postDataJSON()).toEqual({ action: "hide" });
  await expect(page.getByText("Report status: hidden")).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Night train notes" })).toHaveCount(0);
  await page.getByLabel("Status").selectOption("hidden");
  await expect(page.getByRole("row").filter({ hasText: "Night train notes" })).toBeVisible();

  await page.goto(`/blog/${ids.postIds[1]}`);
  await expect(page.getByRole("heading", { name: "This story isn’t available" })).toBeVisible();
});

test("a traveler can report someone else's public itinerary, but not their own (GEN-09)", async ({ page }) => {
  await login(page, "mk-itinerary-owner@example.test", "/my");
  const { id } = await (await page.request.post("/api/__public/seed", { data: { count: 1 } })).json() as { id: string };
  await page.goto(`/itineraries/${id}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("button", { name: "Report itinerary" })).toHaveCount(0); // the owner's own journey
  await page.context().clearCookies();
  await login(page, "mk-itinerary-reader@example.test", "/my");
  await seed(page);
  await page.goto(`/itineraries/${id}`);
  await page.getByRole("button", { name: "Report itinerary" }).click();
  await page.getByRole("dialog").getByLabel("Reason").fill("Fake prices");
  const report = page.waitForRequest((r) => r.url().endsWith("/api/reports"));
  await page.getByRole("dialog").getByRole("button", { name: "Send report" }).click();
  expect((await report).postDataJSON()).toEqual({ targetType: "itinerary", targetId: id, reason: "Fake prices" });
  await expect(page.getByText("Reported. An administrator will review it.")).toBeVisible();
});
