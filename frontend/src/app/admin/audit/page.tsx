import { AuditHistory } from "@/components/admin/audit-history";
import { AdminIdentity } from "@/components/admin/shared";

export default function AuditPage() {
  return (
    <AdminIdentity>
      <AuditHistory />
    </AdminIdentity>
  );
}