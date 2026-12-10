# Shared reference-data controls (GEN-12 / FLT-02)

The official NestJS data is the only source of selectable identifiers. The shared
read-only adapter in `src/lib/reference/{api,types}.ts` uses the public shared
API client, no secrets and no seed/mutation requests. It validates list and detail
responses, projects known fields, checks ten-row pagination, and retains IANA
airport zones. Query filters match the actual DTOs:

| List/detail | Official key | Supported filters (besides page/search) |
| --- | --- | --- |
| /countries[/:code] | code | None |
| /cities[/:id] | city_id | countryCode |
| /airports[/:code] | iata_code | countryCode, cityId |
| /attractions[/:id] | attraction_id | countryCode, cityId |
| /currencies[/:code] | code | None |

`listReferences` sends literal trimmed search and page to the server;
`getReference` returns a validated record or propagates the server error;
`allReferences` reads the bounded official pages and deduplicates by exact ID.
The current CSV dataset is small, so native selects receive the complete
validated list, and airport text filtering is local over those rows. No persistent
cache or fabricated fallback choices; failed lookup is retriable.

## Components and consumers

- `CountrySelect`, `CitySelect`, `AttractionSelect`, `AirportReferenceSelect`
  in `components/reference/reference-select.tsx` take `label`, controlled string
  `value`, `onChange(value, options)`, `onOptions` (stable callback), optional
  `required`, `disabled`, `error`. City supports `countryCodes`; attraction
  supports `cityId`. A parent must clear the dependent city when changing country.
  The shared multiselect `ReferenceSelect` accepts arrays for itinerary countries.
- `AirportSelect` takes validated `airports` from `allReferences("airports")`
  plus label, name, controlled IATA value/onChange, required/disabled/error.
  Search filters the full paginated list by IATA/name/city ID/country/zone.
  The selected option stays visible while filtering. The zone is only displayed;
  Adham's flight logic owns departure and arrival time conversion.
- `CurrencySelect` in `components/reference/currency-select.tsx` returns the
  supported code and reports options to the parent. It preserves an existing
  saved preference if lookup fails and does not allow inventing a new currency.

Example (stable state-setter callback):

```tsx
<CountrySelect label="Country" value={country} onOptions={setCountries}
  onChange={code => { setCountry(code); setCity(""); }} />
<CitySelect label="City" value={city} countryCodes={country ? [country] : []}
  onOptions={setCities} onChange={setCity} />
```

Hotel search/profile, public/private itinerary country/city/attraction and
derived flight search, traveler profile and itinerary costs, public flight search
and airline schedule editing all consume this shared layer. Native labels and
controls are keyboard operable, with loading, empty, error and retry states.
Business validation remains server-authoritative; an unseeded HTTP 503 is not
treated as an empty list.

## Verification

`npm run lint`, `npm run typecheck`, `npm run build`, `npm test` in frontend.
`reference.contract.spec.ts` validates schema, filter rules, metadata and zone;
`reference.browser.spec.ts` checks airport pagination/search/IATA handoff,
dependent city reset and 503 recovery. Existing MK, itinerary, profile and
checkout tests provide cross-feature regression coverage.
Backend `test/reference-data.e2e-spec.ts` and `test/profile.e2e-spec.ts` cover
actual HTTP/seeded MongoDB, invalid inputs and currency validation.
No Atlas or Stripe credentials are needed for these tests.
