export type ReferenceKind =
  | "countries"
  | "cities"
  | "airports"
  | "attractions"
  | "currencies";

export interface ReferenceFilters {
  page?: number;
  search?: string;
  countryCode?: string;
  cityId?: string;
}

export interface Country {
  code: string;
  name: string;
}

export interface City {
  city_id: string;
  name: string;
  country_code: string;
}

export interface Airport {
  iata_code: string;
  name: string;
  time_zone: string;
}

export interface Attraction {
  attraction_id: string;
  name: string;
  city_id: string;
}

export interface Currency {
  code: string;
}

export interface ReferenceMap {
  countries: Country;
  cities: City;
  airports: Airport;
  attractions: Attraction;
  currencies: Currency;
}