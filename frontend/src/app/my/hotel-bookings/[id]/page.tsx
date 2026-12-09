import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { HotelBookingDetail } from "./hotel-booking-detail";

export const metadata = { title: "Hotel reservation" };

export default async function HotelBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <Suspense fallback={<Skeleton label="Loading reservation" />}><HotelBookingDetail key={id} id={id} /></Suspense>;
}
