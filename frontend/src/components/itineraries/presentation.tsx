import type { ReactNode } from "react";
import type { Day, Itinerary } from "@/lib/itineraries/contracts";
import { NativeTotals } from "./summary";
export function DayHeading({ day, children }: { day: Day; children?: ReactNode }) {
  return <header><h3>Day {day.dayNumber} · {day.cityName}</h3><p><time dateTime={day.date}>{day.date}</time></p><p>{day.notes}</p>{children}</header>;
}
export function CityGroups({ groups }: { groups: Itinerary["cityGroups"] }) {
  return <section className="itinerary-panel"><h2>Consecutive city groups</h2>{groups.length ? groups.map((group) => <div className="itinerary-group" key={`${group.cityId}:${group.firstDayNumber}`}><h3>{group.cityName}</h3><p>From day {group.firstDayNumber} · {group.dayCount} days · {group.startDate} to {group.endDate}</p><NativeTotals totals={group.budgetTotals} /></div>) : <p>No days planned.</p>}</section>;
}
