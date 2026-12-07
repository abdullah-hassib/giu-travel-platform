import { api } from "../api/client";

export async function loadCurrencyCodes(signal?: AbortSignal): Promise<string[]> {
  const codes = new Set<string>();
  for (let page = 1; page <= 100; page++) {
    const result = await api.request<unknown>(`/currencies?page=${page}`, { access: "public", signal });
    if (typeof result !== "object" || result === null || !("data" in result) || !("meta" in result) ||
        !Array.isArray(result.data) || typeof result.meta !== "object" || result.meta === null ||
        !("totalPages" in result.meta) || !("page" in result.meta) || !("limit" in result.meta) ||
        result.meta.page !== page || result.meta.limit !== 10 || !Number.isInteger(result.meta.totalPages) ||
        typeof result.meta.totalPages !== "number" || result.meta.totalPages < 0 || result.meta.totalPages > 100) {
      throw new Error("The currency list could not be read. Your saved preference is unchanged.");
    }
    for (const row of result.data as unknown[]) {
      if (typeof row !== "object" || row === null || !("code" in row) || typeof row.code !== "string" || !/^[A-Z]{3}$/.test(row.code)) {
        throw new Error("The currency list could not be read. Your saved preference is unchanged.");
      }
      codes.add(row.code);
    }
    if (page >= result.meta.totalPages) return [...codes];
  }
  throw new Error("The currency list is too large to load safely.");
}
