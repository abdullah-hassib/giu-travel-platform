import { notFound } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { OwnedStatus } from "@/components/checkout/status-page";
import { isId } from "@/lib/checkout/contracts";

export const metadata = { title: "Payment status", robots: { index: false, follow: false } };
export default async function PaymentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <SessionGuard roles={["traveler"]}><OwnedStatus kind="payment" id={id.toLowerCase()} /></SessionGuard>;
}
