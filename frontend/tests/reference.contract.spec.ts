import { test, expect } from "@playwright/test";
import { parseReference, parseReferencePage, referenceQuery } from "../src/lib/reference/api";

test("official identifiers, location and IANA zone are retained; unknown fields are discarded", () => {
  const row = { iata_code: "CAI", name: "Cairo International Airport", city_id: "cairo", country_code: "EG", time_zone: "Africa/Cairo" };
  expect(parseReference("airports", { ...row, unexpected: "ignore" })).toEqual(row);
  expect(parseReference("countries", { code: "EG", name: "Egypt", currency: "EGP" })).toEqual({ code: "EG", name: "Egypt", currency: "EGP" });
  expect(() => parseReference("airports", { ...row, time_zone: "Not/AZone" })).toThrow();
  expect(() => parseReference("airports", { ...row, iata_code: "wrong" })).toThrow();
  expect(() => parseReference("countries", { code: "EG", name: "Egypt" })).toThrow();
});

test("reference adapter encodes literal search and refuses unsupported location filters", () => {
  expect(referenceQuery("airports", { page: 2, countryCode: "EG", cityId: "cairo", search: " Cairo + " })).toBe("/airports?page=2&search=Cairo+%2B&countryCode=EG&cityId=cairo");
  expect(() => referenceQuery("countries", { cityId: "cairo" })).toThrow();
  expect(() => referenceQuery("cities", { cityId: "cairo" })).toThrow();
  expect(() => referenceQuery("currencies", { countryCode: "EG" })).toThrow();
});

test("reference pages validate exact ten-row metadata and dependent filters", () => {
  const page = { data: [{ city_id: "cairo", name: "Cairo", country_code: "EG" }], meta: { page: 1, limit: 10, total: 1, totalPages: 1 } };
  expect(parseReferencePage("cities", page, { countryCode: "EG" })).toEqual(page);
  expect(() => parseReferencePage("cities", page, { countryCode: "FR" })).toThrow();
  expect(() => parseReferencePage("cities", { ...page, meta: { ...page.meta, total: 11 } })).toThrow();
  expect(() => parseReferencePage("cities", { ...page, meta: { ...page.meta, limit: 20 } })).toThrow();
  expect(parseReferencePage("currencies", { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }).data).toEqual([]);
});
