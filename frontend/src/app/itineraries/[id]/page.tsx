import { notFound } from "next/navigation";
import { isId } from "@/lib/itineraries/contracts";
import { PublicDetail } from "@/components/itineraries/public-detail";
export default async function PublicItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!isId(id)) notFound(); return <PublicDetail key={id.toLowerCase()} id={id.toLowerCase()} />;
}
