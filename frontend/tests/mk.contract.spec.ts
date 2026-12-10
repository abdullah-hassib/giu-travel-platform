import { readFileSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { addDays, BOOKING_GROUPS, BOOKING_STATUSES, money, nightsBetween, partyLabel, stayQuery, tierText } from "../src/lib/hotels/contracts";
import { parseTags } from "../src/lib/blog/contracts";

// The frontend sends the names the NestJS DTOs actually declare (MK's backend source).
const source = (path: string) => readFileSync(`../backend/src/modules/${path}`, "utf8");

test("hotel search, booking and review fields match the backend DTOs", () => {
  const hotelDto = source("hotels/dto/hotel.dto.ts");
  for (const field of ["cityId", "countryCode", "checkIn", "checkOut", "guests", "rooms", "minPriceMinor", "maxPriceMinor", "minRating", "sortBy", "order"]) {
    expect(hotelDto).toMatch(new RegExp(`\\b${field}[?!]?\\s*[:=]`));
  }
  const bookingDto = source("hotel-bookings/dto/hotel-booking.dto.ts");
  for (const field of ["hotelId", "roomId", "adults", "childrenAges"]) expect(bookingDto).toMatch(new RegExp(`\\b${field}[?!]?\\s*[:=]`));
  expect(bookingDto).toContain("'upcoming', 'past', 'cancelled'");
  expect([...BOOKING_GROUPS]).toEqual(["upcoming", "past", "cancelled"]);
  const schema = source("hotel-bookings/schemas/hotel-booking.schema.ts");
  for (const status of BOOKING_STATUSES) expect(schema).toContain(`'${status}'`);
  expect(source("reviews/dto/review.dto.ts")).toMatch(/rating!: number[\s\S]*comment\?: string/);
});

test("blog, comment and report fields match the backend DTOs and views", () => {
  const blogDto = source("blog/dto/blog.dto.ts");
  for (const field of ["title", "body", "tags", "status", "search", "tag", "postsPage", "itinerariesPage"]) expect(blogDto).toMatch(new RegExp(`\\b${field}[?!]?\\s*[:=]`));
  expect(source("blog/comments.service.ts")).toContain("authorId: comment.authorId.toString()");
  const reportDto = source("community/dto/report.dto.ts");
  for (const field of ["targetType", "targetId", "reason", "action"]) expect(reportDto).toMatch(new RegExp(`\\b${field}!:`));
  expect(reportDto).toContain("['dismiss', 'hide', 'delete']");
});

test("money, dates, party and tag helpers behave like the backend rules", () => {
  expect(money(63000)).toBe("$630.00");
  expect(nightsBetween("2027-02-27", "2027-03-02")).toBe(3);
  expect(addDays("2027-12-31", 1)).toBe("2028-01-01");
  expect(partyLabel({ adults: 1, children: 2 })).toBe("1 adult, 2 children");
  expect(tierText({ daysBefore: 0, refundPercent: 20 })).toBe("Before check-in day: 20% refund");
  expect(stayQuery(new URLSearchParams("countryCode=EG&checkIn=2027-01-01&checkOut=2027-01-03&guests=2&page=3")).toString()).toBe("checkIn=2027-01-01&checkOut=2027-01-03&guests=2");
  expect(parseTags(" Berlin, food,berlin, ,  Trains ")).toEqual(["berlin", "food", "trains"]);
});
