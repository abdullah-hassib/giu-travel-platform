// Mirrored from AuthUserDto / UsersService.view and user.schema.ts.
// Contract tests compare the role/status codes and DTO fields with that source.
export const USER_ROLES = ["traveler", "admin", "airline_moderator", "hotel_moderator"] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const USER_STATUSES = ["active", "suspended", "deactivated"] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredCurrency: string | null;
  roles: UserRole[];
  status: UserStatus;
  mustChangePassword?: boolean;
}

export interface AuthResponse { user: User }
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  timestamp: string;
}
export interface PageMeta { page: number; limit: number; total: number; totalPages: number }
export interface PageResult<T> { data: T[]; meta: PageMeta }

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export function parseUser(value: unknown): User {
  if (!record(value) || typeof value.id !== "string" || typeof value.email !== "string" ||
      typeof value.fullName !== "string" ||
      !(value.phone === null || typeof value.phone === "string") ||
      !(value.preferredCurrency === null || typeof value.preferredCurrency === "string") ||
      !Array.isArray(value.roles) || value.roles.length === 0 ||
      !value.roles.every((role: unknown) => USER_ROLES.some((known) => role === known)) ||
      !USER_STATUSES.some((known) => value.status === known) ||
      !(value.mustChangePassword === undefined || typeof value.mustChangePassword === "boolean")) {
    throw new Error("The server returned an unsupported identity. Please sign in again.");
  }
  // Project known public fields only, even if a future backend accidentally adds private data.
  return {
    id: value.id, email: value.email, fullName: value.fullName,
    phone: value.phone, preferredCurrency: value.preferredCurrency,
    roles: value.roles as UserRole[], status: value.status as UserStatus,
    mustChangePassword: value.mustChangePassword ?? false,
  };
}

export function parseAuthResponse(value: unknown): AuthResponse {
  if (!record(value)) throw new Error("The server returned an unsupported sign-in response.");
  return { user: parseUser(value.user) };
}
