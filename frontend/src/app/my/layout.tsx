import type { ReactNode } from "react";
import { WorkspaceLayout } from "@/components/layout/workspace-layout";
import { travelerNavigation } from "@/components/layout/navigation";
export default function TravelerLayout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout title="Traveler" roles={["traveler"]} items={travelerNavigation}>{children}</WorkspaceLayout>;
}
