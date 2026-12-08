import { AirlineProfile } from "./airline-profile";
import styles from "../../../flights/flights.module.css";

export const metadata = { title: "Airline profile | GIU Travel" };

export default function AirlineProfilePage() {
  return <>
    <h1 className={styles.heading}>Airline profile</h1>
    <AirlineProfile />
  </>;
}
