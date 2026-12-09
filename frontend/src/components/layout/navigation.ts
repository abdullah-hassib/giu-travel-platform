import type { NavigationItem } from "./workspace-layout";

// Owners enable their entry only when its reviewed page exists. No fake feature routes.
export const travelerNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/my", available: true },
  { label: "My flight bookings", href: "/my/flight-bookings", available: true },
  { label: "My hotel stays", href: "/my/hotel-bookings", available: true },
  { label: "My bookings", href: "/my/bookings", available: false },
  { label: "My itineraries", href: "/my/itineraries", available: true },
  { label: "My journal posts", href: "/blog/manage", available: true },
  { label: "My account", href: "/account", available: true },
];
export const adminNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/admin", available: true },
  { label: "Accounts", href: "/admin/accounts", available: true },
  { label: "Moderators", href: "/admin/moderators", available: true },
  { label: "Providers", href: "/admin/providers", available: true },
  { label: "Bookings", href: "/admin/bookings", available: true },
  { label: "Reports", href: "/admin/reports", available: false },
  { label: "Audit history", href: "/admin/audit", available: true },
];
export const airlineNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/moderator/airline", available: true },
  { label: "Airline profile", href: "/moderator/airline/profile", available: true },
  { label: "Flights", href: "/moderator/airline/flights", available: true },
];
export const hotelNavigation: readonly NavigationItem[] = [
  { label: "Overview", href: "/moderator/hotel", available: true },
  { label: "Hotel profile", href: "/moderator/hotel/profile", available: false },
  { label: "Rooms", href: "/moderator/hotel/rooms", available: false },
  { label: "Reservations", href: "/moderator/hotel/bookings", available: false },
  { label: "Reviews", href: "/moderator/hotel/reviews", available: false },
];
