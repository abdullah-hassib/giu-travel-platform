import { FlightSchedule } from "./flight-schedule";
import styles from "../../../flights/flights.module.css";

export const metadata = { title: "Airline flight schedule | GIU Travel" };

export default function FlightSchedulePage() {
  return <>
    <h1 className={styles.heading}>Flight schedule</h1>
    <FlightSchedule />
  </>;
}
