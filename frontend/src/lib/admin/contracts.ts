import { USER_ROLES, USER_STATUSES, type UserRole, type UserStatus, type PageResult } from "../api/contracts";

export const BOOKING_STATUSES = ["Pending Payment", "Confirmed", "Completed", "Cancelled", "Expired"] as const;
export const PROVIDER_TYPES = ["hotel", "airline"] as const;
export const MODERATOR_ROLES = ["airline_moderator", "hotel_moderator"] as const;
export type ProviderType = (typeof PROVIDER_TYPES)[number];
export type ModeratorRole = (typeof MODERATOR_ROLES)[number];
export interface AdminAccount { id: string; fullName: string; email: string; roles: UserRole[]; status: UserStatus; createdAt: string | null }
export interface AdminBooking { id: string; type: "flight" | "hotel"; reference: string | null; user: { id: string; name: string }; provider: { id: string; name: string }; dates: { from: string; to: string }; amountMinor: number; currency: "USD"; status: (typeof BOOKING_STATUSES)[number]; createdAt: string | null }
export interface ModeratorCreated { id: string; fullName: string; email: string; role: ModeratorRole; providerType: ProviderType; providerId: string; mustChangePassword: true }
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
export const isId = (v: unknown): v is string => typeof v === "string" && /^[a-f\d]{24}$/i.test(v);
const text = (v: unknown): v is string => typeof v === "string";
const timestamp = (v: unknown): v is string | null => v === null || (text(v) && Number.isFinite(Date.parse(v)));
const fail = (): never => { throw new Error("The service returned unsupported administration data. Refresh before continuing."); };
export function calendarDate(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const date = new Date(`${v}T00:00:00.000Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === v;
}
export function parseAccount(v: unknown): AdminAccount {
  if (!record(v) || !isId(v.id) || !text(v.fullName) || !text(v.email) || !Array.isArray(v.roles) || !v.roles.length || !v.roles.every((r: unknown) => USER_ROLES.some((role) => role === r)) || !USER_STATUSES.some((s) => s === v.status) || !timestamp(v.createdAt)) return fail();
  return { id: v.id.toLowerCase(), fullName: v.fullName, email: v.email, roles: v.roles as UserRole[], status: v.status as UserStatus, createdAt: v.createdAt };
}
export function accountAction(account: AdminAccount): "suspend" | "reactivate" | null {
  return account.roles.includes("admin") || account.status === "deactivated" ? null : account.status === "active" ? "suspend" : "reactivate";
}
export function parseBooking(v: unknown): AdminBooking {
  if (!record(v) || !isId(v.id) || !["flight", "hotel"].includes(String(v.type)) || !(v.reference === null || text(v.reference)) || !record(v.user) || !isId(v.user.id) || !text(v.user.name) || !record(v.provider) || !isId(v.provider.id) || !text(v.provider.name) || !record(v.dates) || !text(v.dates.from) || !calendarDate(v.dates.from) || !text(v.dates.to) || !calendarDate(v.dates.to) || typeof v.amountMinor !== "number" || !Number.isSafeInteger(v.amountMinor) || v.amountMinor < 0 || v.currency !== "USD" || !BOOKING_STATUSES.some((s) => s === v.status) || !timestamp(v.createdAt)) return fail();
  return { id: v.id.toLowerCase(), type: v.type as AdminBooking["type"], reference: v.reference, user: { id: v.user.id, name: v.user.name }, provider: { id: v.provider.id, name: v.provider.name }, dates: { from: v.dates.from, to: v.dates.to }, amountMinor: v.amountMinor, currency: "USD", status: v.status as AdminBooking["status"], createdAt: v.createdAt };
}
export function parsePage<T>(v: unknown, row: (value: unknown) => T): PageResult<T> {
  if (!record(v) || !Array.isArray(v.data) || !record(v.meta)) return fail();
  const m = v.meta;
  if (![m.page, m.limit, m.total, m.totalPages].every((n) => typeof n === "number" && Number.isSafeInteger(n)) || Number(m.page) < 1 || m.limit !== 10 || Number(m.total) < 0 || m.totalPages !== Math.ceil(Number(m.total) / 10) || v.data.length > 10 || v.data.length > Number(m.total)) return fail();
  return { data: v.data.map(row), meta: { page: Number(m.page), limit: 10, total: Number(m.total), totalPages: Number(m.totalPages) } };
}
export const parseAccounts = (v: unknown) => parsePage(v, parseAccount);
export const parseBookings = (v: unknown) => parsePage(v, parseBooking);
export function parseModerator(v: unknown): ModeratorCreated {
  if (!record(v) || !isId(v.id) || !text(v.fullName) || !text(v.email) || !MODERATOR_ROLES.some((r) => r === v.role) || !isId(v.providerId) || v.providerType !== (v.role === "airline_moderator" ? "airline" : "hotel") || v.mustChangePassword !== true) return fail();
  return { id: v.id, fullName: v.fullName, email: v.email, role: v.role as ModeratorRole, providerType: v.providerType as ProviderType, providerId: v.providerId.toLowerCase(), mustChangePassword: true };
}
export const usd = (minor: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(minor / 100);
export function listPath(resource: "accounts" | "bookings", page: number, fields: Record<string, string>): string {
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.floor(Number.MAX_SAFE_INTEGER / 10)) throw new Error("Invalid page.");
  const allowed = resource === "accounts" ? ["search", "role", "status"] : ["type", "status", "from", "to"];
  const query = new URLSearchParams({ page: String(page) });
  for (const [key, value] of Object.entries(fields)) { if (!allowed.includes(key)) throw new Error("Unsupported administration filter."); if (value.trim()) query.set(key, value.trim()); }
  return `/admin/${resource}?${query}`;
}
