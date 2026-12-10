"use client";
import { useEffect, useState } from "react";
import { references, type Reference } from "../itineraries/references";

// Hotel results only carry cityId/countryCode. The official reference list is small,
// so it is loaded once per page visit and used to print real names.
let loading: Promise<{ countries: Reference[]; cities: Reference[] }> | null = null;

function loadPlaces() {
  loading ??= Promise.all([references("countries"), references("cities")])
    .then(([countries, cities]) => ({ countries, cities }))
    .catch((error) => { loading = null; throw error; });
  return loading;
}

export function usePlaces() {
  const [places, setPlaces] = useState<{ countries: Reference[]; cities: Reference[] }>();
  useEffect(() => {
    let active = true;
    loadPlaces().then((value) => { if (active) setPlaces(value); }, () => { /* names fall back to the ids */ });
    return () => { active = false; };
  }, []);
  const city = (id: string) => places?.cities.find((entry) => entry.id === id)?.name ?? readable(id);
  const country = (code: string) => places?.countries.find((entry) => entry.id === code)?.name ?? code;
  return { place: (cityId: string, countryCode: string) => `${city(cityId)}, ${country(countryCode)}`, city, country };
}

const readable = (id: string) => id.split(/[_-]/).map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ");
