import isEmail from "validator/lib/isEmail";
import isLength from "validator/lib/isLength";
import { parsePhoneNumber } from "libphonenumber-js/max";
import { ApiError } from "../api/errors";

export type FieldErrors = Record<string, string | undefined>;
export const validEmail = (value: string) => isEmail(value.trim());
export const validName = (value: string) => isLength(value.trim(), { min: 2, max: 100 });
export const validPassword = (value: string) => isLength(value, { min: 8, max: 128 }) && /^(?=.*\p{L})(?=.*\d)[\s\S]*$/u.test(value);
export const PASSWORD_HINT = "8–128 characters, including at least one letter and one digit.";
export function validPhone(value: string): boolean {
  if (!value.trim()) return true; // Blank is sent as null to clear it.
  try { return parsePhoneNumber(value.trim()).isValid(); } catch { return false; }
}
export function serverFields(error: unknown, fields: readonly string[]): FieldErrors {
  const result: FieldErrors = {};
  if (error instanceof ApiError) for (const message of error.messages) {
    const key = fields.find((field) => message.toLowerCase().startsWith(field.toLowerCase()));
    if (key) result[key] = message;
  }
  return result;
}
export function clearPasswords(form: HTMLFormElement, names: readonly string[]) {
  for (const name of names) {
    const input = form.elements.namedItem(name);
    if (input instanceof HTMLInputElement) input.value = "";
  }
}
