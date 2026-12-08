import type { Airport, Flight } from "./flight-contracts";
import styles from "./flights.module.css";

export function fare(amount: number, currency: string) {
  return new Intl.NumberFormat("en", { style: "currency", currency }).format(amount / 100);
}

function AirportTime({ airport, instant }: { airport: Airport; instant: string }) {
  const local = new Intl.DateTimeFormat("en", {
    timeZone: airport.time_zone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(instant));

  return <div>
    <strong>{airport.iata_code}</strong> {airport.name}
    <div><time dateTime={instant}>{local}</time></div>
    <small className="muted">{airport.time_zone}</small>
  </div>;
}

export function FlightSummary({ flight, party = false }: { flight: Flight; party?: boolean }) {
  const hours = Math.floor(flight.durationMinutes / 60);
  const minutes = flight.durationMinutes % 60;

  return <>
    <div className={styles.route}>
      <AirportTime airport={flight.departureAirport} instant={flight.departureAt} />
      <p className="muted">{hours}h {minutes}m</p>
      <AirportTime airport={flight.arrivalAirport} instant={flight.arrivalAt} />
    </div>
    <ul className={styles.cabins}>
      {flight.cabins.map((cabin) => <li key={cabin.category}>
        <strong>{cabin.category}</strong>
        <span>{fare(party ? cabin.totalAmountMinor : cabin.pricePerSeatMinor, flight.currency)} {party ? "for the party" : "per seat"}</span>
        <small>{cabin.availableSeats} seats available · {cabin.freeBags} free bags · {cabin.maxWeightPerBag} kg per bag</small>
      </li>)}
    </ul>
  </>;
}
