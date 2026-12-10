import { api } from "@/lib/api/client";
import type { PageResult } from "@/lib/api/contracts";
import type {
  ReferenceKind,
  ReferenceFilters,
  ReferenceMap,
} from "./types";

export async function listReferences<K extends ReferenceKind>(
  kind: K,
  filters: ReferenceFilters = {},
  signal?: AbortSignal,
): Promise<PageResult<ReferenceMap[K]>> {
  const params = new URLSearchParams();

  params.set("page", String(filters.page ?? 1));

  if (filters.search?.trim()) {
    params.set("search", filters.search.trim());
  }

  if (filters.countryCode) {
    params.set("countryCode", filters.countryCode);
  }

  if (filters.cityId) {
    params.set("cityId", filters.cityId);
  }

  return api.request<PageResult<ReferenceMap[K]>>(
    `/${kind}?${params.toString()}`,
    { access: "public", signal },
  );
}

export async function getReference<K extends ReferenceKind>(
  kind: K,
  id: string,
  signal?: AbortSignal,
): Promise<ReferenceMap[K]> {
  return api.request<ReferenceMap[K]>(
    `/${kind}/${encodeURIComponent(id)}`,
    { access: "public", signal },
  );
}