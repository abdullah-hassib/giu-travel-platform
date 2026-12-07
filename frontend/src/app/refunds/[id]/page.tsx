import { notFound } from "next/navigation";
import { SessionGuard } from "@/components/auth/session-guard";
import { OwnedStatus } from "@/components/checkout/status-page";
import { isId } from "@/lib/checkout/contracts";

export const metadata = { title: "Refund status", robots: { index: false, follow: false } };
export default async function RefundPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isId(id)) notFound();
  return <SessionGuard roles={["traveler"]}><OwnedStatus kind="refund" id={id.toLowerCase()} /></SessionGuard>;
}
