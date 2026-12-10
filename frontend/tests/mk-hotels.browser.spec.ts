import { test, expect, type Page } from "@playwright/test";

// MK M2 hotel journeys against tests/mk-fixture.mjs (no NestJS, MongoDB or Stripe involved).
const iso = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
type Seed = { hotelId: string; otherHotelId: string; roomIds: string[]; bookingIds: string[]; reviewId: string };

async function signIn(page: Page, email: string) {
  await page.getByLabel(/^Email address/).fill(email);
  await page.getByLabel(/^Password/).fill("ControlledFixture1");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}
async function login(page: Page, email: string, home: string) {
  await page.goto("/login"); await signIn(page, email); await expect(page).toHaveURL(home);
}
async function seed(page: Page, options: Record<string, unknown> = {}): Promise<Seed> {
  return (await page.request.post("/api/__mk/seed", { data: options })).json();
}

test("guest search keeps its state through detail and back, then books two rooms after sign-in (demo 1)", async ({ page }) => {
  const ids = await seed(page);
  await page.goto("/hotels");
  await expect(page.getByRole("heading", { name: "Where are you headed?" })).toBeVisible();
  await page.getByLabel("Country", { exact: true }).selectOption("EG");
  await page.getByLabel("City", { exact: true }).selectOption("cairo");
  await page.getByLabel("Check-in").fill(iso(10));
  await page.getByLabel("Check-out").fill(iso(13));
  await page.getByLabel(/^Guests/).fill("3");
  await page.getByLabel(/^Rooms/).fill("2");
  const search = page.waitForRequest((r) => r.url().includes("/api/hotels/search?"));
  await page.getByRole("button", { name: "Search stays" }).click();
  expect(Object.fromEntries(new URL((await search).url()).searchParams)).toEqual({ countryCode: "EG", cityId: "cairo", checkIn: iso(10), checkOut: iso(13), guests: "3", rooms: "2", sortBy: "price" });
  // Nile Corner Inn has only one room, so it cannot host a two-room search.
  await expect(page.getByRole("link", { name: "Courtyard House", exact: true })).toBeVisible();
  await expect(page.getByText("Nile Corner Inn")).toHaveCount(0);
  await expect(page.getByText("3 rooms free for your whole stay.")).toBeVisible();

  await page.getByRole("link", { name: "Courtyard House", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Courtyard House" })).toBeVisible();
  await expect(page.getByText("7 days or more before check-in: 100% refund")).toBeVisible();
  await page.getByRole("link", { name: "← Back to results" }).click();
  await expect(page.getByLabel("Check-in")).toHaveValue(iso(10));
  await expect(page.getByLabel(/^Rooms/)).toHaveValue("2");
  await page.getByRole("link", { name: "Courtyard House", exact: true }).click();

  const rooms = page.getByRole("checkbox");
  await expect(rooms).toHaveCount(3);
  await page.getByText("101 · Double").click();
  await page.getByText("102 · Twin").click();
  await page.getByRole("link", { name: /Continue with 2 rooms/ }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=/);
  await signIn(page, "mk-booker@example.test");
  await expect(page).toHaveURL(new RegExp(`/hotels/${ids.hotelId}/book\\?`));

  const twin = page.getByRole("group", { name: /102 · Twin/ });
  await twin.getByRole("button", { name: "Add a child" }).click();
  await twin.getByLabel("Adults").selectOption("2");
  await page.getByRole("button", { name: "Hold rooms for 10 minutes" }).click();
  await expect(page.getByText("102: sleeps at most 2.")).toBeVisible();
  await twin.getByLabel("Adults").selectOption("1");
  await twin.getByLabel("Child 1 age").selectOption("7");
  const hold = page.waitForRequest((r) => r.url().endsWith("/api/hotel-bookings") && r.method() === "POST");
  await page.getByRole("button", { name: "Hold rooms for 10 minutes" }).click();
  expect((await hold).postDataJSON()).toEqual({ hotelId: ids.hotelId, checkIn: iso(10), checkOut: iso(13), rooms: [
    { roomId: ids.roomIds[0], adults: 2, childrenAges: [] }, { roomId: ids.roomIds[1], adults: 1, childrenAges: [7] }] });
  await expect(page.getByRole("heading", { name: "Your rooms are held." })).toBeVisible();
  await expect(page.getByText("$630.00")).toBeVisible(); // (120 + 90) x 3 nights, from the server
  const checkout = page.getByRole("link", { name: /Continue to secure checkout/ });
  const href = await checkout.getAttribute("href");
  expect(href).toMatch(/^\/checkout\/hotel\/[a-f\d]{24}\?returnTo=%2Fmy%2Fhotel-bookings%2F[a-f\d]{24}$/);
});

test("invalid dates never reach the API and an empty search explains itself", async ({ page }) => {
  await seed(page);
  const searches: string[] = [];
  page.on("request", (r) => { if (r.url().includes("/api/hotels/search")) searches.push(r.url()); });
  await page.goto("/hotels");
  await page.getByLabel("Country", { exact: true }).selectOption("GB");
  await page.getByLabel("Check-in").fill(iso(-2));
  await page.getByLabel("Check-out").fill(iso(-3));
  await page.getByRole("button", { name: "Search stays" }).click();
  await expect(page.getByText("Check-in cannot be in the past.")).toBeVisible();
  await expect(page.getByText("Check-out must be after check-in.")).toBeVisible();
  expect(searches).toHaveLength(0);
  await page.getByLabel("Check-in").fill(iso(5));
  await page.getByLabel("Check-out").fill(iso(6));
  await page.getByLabel(/^Guests/).fill("9");
  await page.getByRole("button", { name: "Search stays" }).click();
  await expect(page.getByRole("heading", { name: "No stays match yet" })).toBeVisible();
});

test("a conflicting multi-room hold shows that nothing was held and how to retry (demo 2)", async ({ page }) => {
  await login(page, "mk-conflict@example.test", "/my");
  const ids = await seed(page, { conflict: true });
  await page.goto(`/hotels/${ids.hotelId}/book?checkIn=${iso(10)}&checkOut=${iso(12)}&guests=2&roomIds=${ids.roomIds[0]},${ids.roomIds[1]}`);
  await page.getByRole("button", { name: "Hold rooms for 10 minutes" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "A room was just taken" });
  await expect(alert).toContainText("Nothing was held");
  await expect(alert.getByRole("link", { name: /Choose rooms again/ })).toHaveAttribute("href", `/hotels/${ids.hotelId}?checkIn=${iso(10)}&checkOut=${iso(12)}&guests=2`);
  await expect(page.getByText("Your rooms are held.")).toHaveCount(0);
});

test("reservations: expired never looks confirmed, whole cancellation uses the server refund, one review per stay", async ({ page }) => {
  await login(page, "mk-traveler@example.test", "/my");
  const ids = await seed(page);
  await page.getByRole("link", { name: "My hotel stays" }).click();
  await expect(page.getByRole("link", { name: "Courtyard House", exact: true })).toHaveCount(1); // upcoming: only the Confirmed stay

  await page.getByRole("link", { name: "Courtyard House", exact: true }).click();
  await page.getByRole("button", { name: "Cancel reservation" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Refund: 100% = $360.00");
  await expect(dialog).toContainText("cancelled together");
  await dialog.getByRole("button", { name: "Yes, cancel it" }).click();
  await expect(page.getByText("A refund of $360.00 was created")).toBeVisible();
  await expect(page.getByText("Cancelled", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Cancel reservation" })).toHaveCount(0);

  await page.goto(`/my/hotel-bookings/${ids.bookingIds[2]}`);
  await expect(page.getByText("This hold expired")).toBeVisible();
  await expect(page.getByText("Confirmed", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Continue to checkout" })).toHaveCount(0);

  await page.goto(`/my/hotel-bookings/${ids.bookingIds[1]}`);
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText("Choose a rating from 1 to 5 stars.")).toBeVisible();
  await page.getByLabel("4 out of 5").check({ force: true });
  await page.getByLabel("Review (optional)").fill("Quiet rooms, great breakfast.");
  await page.getByRole("button", { name: "Publish review" }).click();
  await expect(page.getByText("Your review is published")).toBeVisible();
  await expect(page.getByText("Quiet rooms, great breakfast.")).toBeVisible();
  await page.getByRole("button", { name: "Edit review" }).click();
  await page.getByLabel("2 out of 5").check({ force: true });
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Review updated.")).toBeVisible();
  await page.getByRole("button", { name: "Delete review" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete review" }).click();
  await expect(page.getByRole("button", { name: "Publish review" })).toBeVisible();

  await page.goto(`/my/hotel-bookings/${ids.bookingIds[3]}`); // another traveler's booking
  await expect(page.getByRole("heading", { name: "Reservation unavailable" })).toBeVisible();
});

test("hotel moderator adds a room, is refused unsafe blocks, edits tiers, sees reservations and replies (demo 3)", async ({ page }) => {
  await login(page, "hotel_moderator@mk.example", "/moderator/hotel");
  const ids = await seed(page);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Courtyard House" })).toBeVisible();

  await page.getByRole("link", { name: "Rooms & calendar" }).first().click();
  await page.getByText("Add a room").click();
  const add = page.getByRole("form", { name: "Add a room" });
  await add.getByLabel(/Room number/).fill("101");
  await add.getByLabel(/^Type/).fill("Suite");
  await add.getByLabel(/Price per night/).fill("150");
  await add.getByRole("button", { name: "Add room" }).click();
  await expect(add.getByText("A room with this name already exists")).toBeVisible();
  await add.getByLabel(/Room number/).fill("301");
  await add.getByRole("button", { name: "Add room" }).click();
  await expect(page.getByText("Room 301 added.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "301 · Suite" })).toBeVisible();

  const room101 = page.getByRole("article", { name: "101 · Double" });
  const block = room101.getByRole("form", { name: "Add blocked dates" });
  await block.getByLabel("First night").fill(iso(21));
  await block.getByLabel("Day after the last night").fill(iso(22));
  await block.getByRole("button", { name: "Block dates" }).click();
  await expect(room101.getByText("Blocked dates overlap an existing reservation")).toBeVisible();
  await block.getByLabel("First night").fill(iso(50));
  await block.getByLabel("Day after the last night").fill(iso(52));
  await block.getByRole("button", { name: "Block dates" }).click();
  await expect(room101.getByText("Dates blocked.")).toBeVisible();
  await room101.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Delete room" }).click();
  await expect(page.getByRole("dialog")).toContainText("deactivate it instead");
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  await page.getByLabel("Show").selectOption("31");
  await expect(page.getByRole("table").getByText(/^HTL-/).first()).toBeVisible(); // booked night with its reference

  await page.getByRole("link", { name: "Hotel profile" }).click();
  await page.getByRole("button", { name: "Add a tier" }).click();
  await page.getByLabel("Tier 3: days before check-in").fill("7");
  await page.getByLabel("Tier 3: refund %").fill("80");
  await page.getByRole("button", { name: "Save policies" }).click();
  await expect(page.getByText("Each tier needs a different number of days.")).toBeVisible();
  await page.getByLabel("Tier 3: days before check-in").fill("30");
  const put = page.waitForRequest((r) => r.url().endsWith(`/api/hotels/${ids.hotelId}/policies`) && r.method() === "PUT");
  await page.getByRole("button", { name: "Save policies" }).click();
  expect((await put).postDataJSON().cancellationTiers).toEqual([{ daysBefore: 7, refundPercent: 100 }, { daysBefore: 2, refundPercent: 50 }, { daysBefore: 30, refundPercent: 80 }]);
  await expect(page.getByText("Policies saved.")).toBeVisible();

  await page.getByRole("link", { name: "Reservations" }).click();
  await expect(page.getByRole("rowheader", { name: /Other Guest/ })).toBeVisible();

  await page.getByRole("link", { name: "Reviews" }).click();
  await page.getByRole("button", { name: "Reply" }).click();
  await page.getByLabel("Your reply").fill("Thank you, Lena. See you again soon.");
  await page.getByRole("button", { name: "Publish reply" }).click();
  await expect(page.getByText("Your hotel’s response")).toBeVisible();
  await page.goto(`/hotels/${ids.hotelId}`);
  await expect(page.getByText("Response from the hotel")).toBeVisible();
  await expect(page.getByText("Thank you, Lena. See you again soon.")).toBeVisible();
  await expect(page.getByText("Test Traveler")).toHaveCount(0); // the moderator's name is never shown
});

test("travelers and unassigned moderators cannot use the hotel workspace", async ({ page }) => {
  await login(page, "mk-nosy@example.test", "/my");
  await seed(page);
  await page.goto("/moderator/hotel/rooms");
  await expect(page.getByRole("heading", { name: "This area isn’t available to your account" })).toBeVisible();
  await page.context().clearCookies();
  await login(page, "hotel_moderator@unassigned.example", "/moderator/hotel");
  await page.goto("/moderator/hotel/profile");
  await expect(page.getByText("isn’t assigned to a hotel")).toBeVisible();
  await expect(page.getByRole("button", { name: "Save profile" })).toHaveCount(0);
});
