import { allReferences } from "@/lib/reference/api";
export function loadAirports(signal: AbortSignal) {
  return allReferences("airports", {}, signal);
}
