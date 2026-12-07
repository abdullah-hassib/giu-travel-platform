import { Suspense } from "react";
import { notFound } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { CheckoutSession } from "@/components/checkout/checkout";
import { PageState } from "@/components/ui/status";
import { isBookingType, isId } from "@/lib/checkout/contracts";

export const metadata = { title: "Secure checkout", robots: { index: false, follow: false } };
export default async function CheckoutPage({ params }: { params: Promise<{ type: string; bookingId: string }> }) {
  const { type, bookingId } = await params;
  if (!isBookingType(type) || !isId(bookingId)) notFound();
  return <SessionGuard roles={["traveler"]}><Suspense fallback={<PageState loading title="Loading checkout…" />}><CheckoutSession type={type} bookingId={bookingId.toLowerCase()} /></Suspense></SessionGuard>;
}
