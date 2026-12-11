import { WorkspaceHome } from "@/components/layout/workspace-home";
import { LinkButton } from "@/components/ui/button";
import styles from "../../flights/flights.module.css";

export default function AirlineHome() {
  return <>
    <WorkspaceHome title="Airline overview" description="Manage your assigned airline and view its flight schedule." />
    <div className={styles.results}><div className="actions">
      <LinkButton href="/moderator/airline/profile">Airline profile</LinkButton>
      <LinkButton href="/moderator/airline/flights" variant="secondary">Flight schedule</LinkButton>
    </div></div>
  </>;
}
