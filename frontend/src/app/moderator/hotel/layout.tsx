import type { ReactNode } from "react";
import { WorkspaceLayout } from "@/components/layout/workspace-layout";
import { hotelNavigation } from "@/components/layout/navigation";
export default function HotelLayout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout title="Hotel" roles={["hotel_moderator"]} items={hotelNavigation}>{children}</WorkspaceLayout>;
}
