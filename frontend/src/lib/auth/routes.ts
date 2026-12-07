import type { User, UserRole } from "../api/contracts";

export const ROLE_LABELS: Record<UserRole, string> = {
  traveler: "Traveler", admin: "Administrator",
  airline_moderator: "Airline moderator", hotel_moderator: "Hotel moderator",
};
export const ROLE_HOMES: Record<UserRole, string> = {
  traveler: "/my", admin: "/admin",
  airline_moderator: "/moderator/airline", hotel_moderator: "/moderator/hotel",
};

export function roleHome(user: User): string {
  if (user.mustChangePassword) return "/account/password";
  const priority: UserRole[] = ["admin", "airline_moderator", "hotel_moderator", "traveler"];
  return ROLE_HOMES[priority.find((role) => user.roles.includes(role)) ?? "traveler"];
}

export function safeReturnUrl(value: string | null | undefined, fallback = "/"): string {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\x00-\x20\x7f]/.test(value)) return fallback;
  try {
    let decoded = value.split(/[?#]/)[0];
    for (let step = 0; step < 3; step++) {
      decoded = decodeURIComponent(decoded);
      if (decoded.startsWith("//") || /[\\\x00-\x20\x7f]/.test(decoded)) return fallback;
    }
    const url = new URL(value, "https://giu.invalid");
    if (url.origin !== "https://giu.invalid" || /^\/(api|_next|login)(\/|$)/.test(url.pathname) ||
        /^\/(api|_next|login)(\/|$)/.test(decoded)) return fallback;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch { return fallback; }
}

export function loginUrl(returnTo: string): string {
  return `/login?returnTo=${encodeURIComponent(safeReturnUrl(returnTo))}`;
}
