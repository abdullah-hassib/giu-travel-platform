import type { ReactNode } from "react";
import { WorkspaceLayout } from "@/components/layout/workspace-layout";
import { adminNavigation } from "@/components/layout/navigation";
export default function AdminLayout({ children }: { children: ReactNode }) {
  return <WorkspaceLayout title="Administration" roles={["admin"]} items={adminNavigation}>{children}</WorkspaceLayout>;
}
