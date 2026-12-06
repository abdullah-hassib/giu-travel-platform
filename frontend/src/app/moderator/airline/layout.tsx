import type { ReactNode } from "react";
import { WorkspaceLayout } from "@/components/layout/workspace-layout";
import { airlineNavigation } from "@/components/layout/navigation";
export default function AirlineLayout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout title="Airline" roles={["airline_moderator"]} items={airlineNavigation}>{children}</WorkspaceLayout>;
}
