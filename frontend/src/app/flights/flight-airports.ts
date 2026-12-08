"use client";

import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import type { Airport } from "./flight-contracts";

export async function loadAirports(signal: AbortSignal) {
  const airports: Airport[] = [];
  let page = 1;
  let totalPages: number;
  do {
    const result = await api.request<PageResult<Airport>>(`/airports?page=${page}`, { access: "public", signal });
    airports.push(...result.data);
    totalPages = result.meta.totalPages;
    page += 1;
  } while (page <= totalPages);
  return airports;
}
