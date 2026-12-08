import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { BookingList } from "./booking-list";
import styles from "../../flights/flights.module.css";

export const metadata = { title: "My flight bookings | GIU Travel" };

export default function FlightBookingsPage() {
  return <>
    <h1 className={styles.heading}>My flight bookings</h1>
    <Suspense fallback={<Skeleton label="Loading flight bookings" />}><BookingList /></Suspense>
  </>;
}
