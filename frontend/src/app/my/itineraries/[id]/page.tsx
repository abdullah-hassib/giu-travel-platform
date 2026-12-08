import { notFound } from "next/navigation";
import { ItineraryEditor } from "@/components/itineraries/editor";
import { isId } from "@/lib/itineraries/contracts";
export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params; if (!isId(id)) notFound(); return <ItineraryEditor id={id.toLowerCase()} />;
}
