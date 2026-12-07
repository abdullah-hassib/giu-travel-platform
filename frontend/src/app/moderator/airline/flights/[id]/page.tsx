import { FlightRosterPageContent } from "./flight-roster";

export const metadata = { title: "Flight roster | GIU Travel" };

export default async function FlightRosterPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <FlightRosterPageContent key={id} id={id} />;
}
