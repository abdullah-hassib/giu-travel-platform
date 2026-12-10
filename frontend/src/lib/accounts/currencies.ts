import { allReferences } from "../reference/api";
export async function loadCurrencyCodes(signal?: AbortSignal): Promise<string[]> {
  return (await allReferences("currencies", {}, signal)).map(row => row.code);
}
