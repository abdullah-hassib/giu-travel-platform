import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { FlightSearch } from "./search";
import styles from "./flights.module.css";

export const metadata = { title: "Find flights | GIU Travel" };

export default function FlightsPage() {
  return <div className={`container ${styles.page}`}>
    <h1 className={styles.heading}>Find flights</h1>
    <Suspense fallback={<Skeleton label="Loading flight search" />}>
      <FlightSearch />
    </Suspense>
  </div>;
}
