import { WorkspaceHome } from "@/components/layout/workspace-home";
import { LinkButton } from "@/components/ui/button";
export default function AdminHome() {
  return <><WorkspaceHome title="Administration overview" description="Your home for looking after the travel community." />
    <section className="admin-panel"><h2>Manage the platform</h2><div className="actions"><LinkButton href="/admin/accounts">Accounts</LinkButton><LinkButton href="/admin/moderators" variant="secondary">Create moderator</LinkButton><LinkButton href="/admin/providers" variant="secondary">Provider status</LinkButton><LinkButton href="/admin/bookings" variant="secondary">Booking oversight</LinkButton></div><p className="muted">Reporting, content moderation and audit tools will appear here when available.</p></section></>;
}
