import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Skeleton } from "@/components/ui/status";
import { isId } from "@/lib/hotels/contracts";
import { HotelDetail } from "./hotel-detail";
import styles from "../hotels.module.css";

export const metadata = { title: "Hotel" };

// Rendered on demand; availability changes by the minute, so the data is read live in the browser.
export default async function HotelPage({ params }: { params: Promise<{ hotelId: string }> }) {
  const { hotelId } = await params;
  if (!isId(hotelId)) notFound();
  return <div className={`container ${styles.page}`}>
    <Suspense fallback={<Skeleton label="Loading hotel" />}><HotelDetail hotelId={hotelId} /></Suspense>
  </div>;
}
