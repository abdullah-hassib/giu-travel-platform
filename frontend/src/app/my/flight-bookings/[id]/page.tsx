import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { BookingDetail } from "./booking-detail";

export const metadata = { title: "Flight booking details | GIU Travel" };

export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<Skeleton label="Loading flight booking" />}><BookingDetail id={id} /></Suspense>;
}
