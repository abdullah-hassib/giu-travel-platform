import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { FlightDetails } from "./flight-details";
import styles from "../flights.module.css";

export const metadata = { title: "Flight details | GIU Travel" };

export default async function FlightDetailsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <div className={`container ${styles.page}`}>
    <Suspense fallback={<Skeleton label="Loading flight details" />}>
      <FlightDetails id={id} />
    </Suspense>
  </div>;
}
