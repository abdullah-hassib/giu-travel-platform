import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { HotelBookingList } from "./hotel-booking-list";

export const metadata = { title: "My hotel stays" };

export default function MyHotelBookingsPage() {
  return <section className="admin-page">
    <header className="admin-heading"><p className="eyebrow">Traveler</p><h1>My hotel stays</h1>
      <p className="muted">Holds waiting for payment, confirmed stays, and your history.</p></header>
    <Suspense fallback={<Skeleton label="Loading reservations" />}><HotelBookingList /></Suspense>
  </section>;
}
