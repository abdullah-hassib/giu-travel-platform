import { WorkspaceHome } from "@/components/layout/workspace-home";
import { HotelOverview } from "./hotel-overview";

export default function HotelHome() {
  return <>
    <WorkspaceHome title="Hotel overview" description="Manage your assigned hotel: its profile, rooms, availability, reservations and reviews." />
    <HotelOverview />
  </>;
}
