import type { NavigationItem } from "./workspace-layout";

// Owners enable their entry only when its reviewed page exists. No fake feature routes.
export const travelerNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/my", available: true },
  { label: "My bookings", href: "/my/bookings", available: false },
  { label: "My itineraries", href: "/my/itineraries", available: false },
  { label: "My account", href: "/account", available: false },
];
export const adminNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/admin", available: true },
  { label: "Accounts", href: "/admin/accounts", available: false },
  { label: "Moderators", href: "/admin/moderators", available: false },
  { label: "Providers", href: "/admin/providers", available: false },
  { label: "Bookings", href: "/admin/bookings", available: false },
  { label: "Reports", href: "/admin/reports", available: false },
  { label: "Audit history", href: "/admin/audit", available: false },
];
export const airlineNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/moderator/airline", available: true },
  { label: "Airline profile", href: "/moderator/airline/profile", available: false },
  { label: "Flights", href: "/moderator/airline/flights", available: false },
  { label: "Bookings", href: "/moderator/airline/bookings", available: false },
];
export const hotelNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/moderator/hotel", available: true },
  { label: "Hotel profile", href: "/moderator/hotel/profile", available: false },
  { label: "Rooms", href: "/moderator/hotel/rooms", available: false },
  { label: "Reservations", href: "/moderator/hotel/bookings", available: false },
  { label: "Reviews", href: "/moderator/hotel/reviews", available: false },
];
