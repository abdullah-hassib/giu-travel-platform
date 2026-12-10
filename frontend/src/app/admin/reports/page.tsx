import { Reports } from "@/components/admin/reports";
import { AdminIdentity } from "@/components/admin/shared";

export const metadata = { title: "Reports" };

export default function ReportsPage() { return <AdminIdentity><Reports /></AdminIdentity>; }
