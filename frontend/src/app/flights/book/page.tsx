import { Suspense } from "react";
import { SessionGuard } from "@/components/auth/session-guard";
import { Skeleton } from "@/components/ui/status";
import { FlightBooking } from "./flight-booking";
import styles from "../flights.module.css";

export const metadata = { title: "Passenger details | GIU Travel" };

export default function FlightBookingPage() {
  return <div className={`container ${styles.page}`}>
    <h1 className={styles.heading}>Passenger details</h1>
    <Suspense fallback={<Skeleton label="Loading booking" />}>
      <SessionGuard roles={["traveler"]}><FlightBooking /></SessionGuard>
    </Suspense>
  </div>;
}
