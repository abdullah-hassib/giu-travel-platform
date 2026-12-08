// Decimal text <-> integer minor units. Never multiply/divide Number money values.
export function precision(currency: string): number {
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Select an official currency.");
  const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
  if (digits === undefined) throw new Error("Currency precision is unavailable.");
  return digits;
}
export function moneyInput(amountMinor: number, currency: string): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) throw new Error("Invalid amount.");
  const digits = precision(currency), raw = BigInt(amountMinor).toString().padStart(digits + 1, "0");
  return digits ? `${raw.slice(0, -digits)}.${raw.slice(-digits)}` : raw;
}
export function minorUnits(value: string, currency: string, allowed: readonly string[]): number {
  if (!allowed.includes(currency)) throw new Error("Select an available official currency.");
  const digits = precision(currency), raw = value.trim();
  if (!new RegExp(`^\\d+${digits ? `(\\.\\d{1,${digits}})?` : ""}$`).test(raw)) throw new Error(`Enter a non-negative amount with ${digits ? `at most ${digits} decimal places` : "no decimal places"} for ${currency}.`);
  const [whole, fraction = ""] = raw.split(".");
  const result = BigInt(whole) * 10n ** BigInt(digits) + BigInt(fraction.padEnd(digits, "0") || "0");
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error("Amount exceeds the supported safe range.");
  return Number(result);
}
export function money(amountMinor: number, currency: string): string {
  const [whole, fraction] = moneyInput(amountMinor, currency).split(".");
  return `${new Intl.NumberFormat("en-US").format(BigInt(whole))}${fraction === undefined ? "" : `.${fraction}`} ${currency}`;
}
