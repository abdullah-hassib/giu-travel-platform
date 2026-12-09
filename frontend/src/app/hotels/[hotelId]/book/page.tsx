import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { Skeleton } from "@/components/ui/status";
import { isId } from "@/lib/hotels/contracts";
import { HotelBookingForm } from "./hotel-booking";
import styles from "../../hotels.module.css";

export const metadata = { title: "Book rooms" };

// Booking needs a traveler session; guests are sent to sign in and come back here (query kept).
export default async function BookHotelPage({ params }: { params: Promise<{ hotelId: string }> }) {
  const { hotelId } = await params;
  if (!isId(hotelId)) notFound();
  return <div className={`container ${styles.page}`}>
    <SessionGuard roles={["traveler"]}>
      <Suspense fallback={<Skeleton label="Loading booking" />}><HotelBookingForm hotelId={hotelId} /></Suspense>
    </SessionGuard>
  </div>;
}
