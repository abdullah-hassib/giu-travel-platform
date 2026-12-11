"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Alert, PageState, Skeleton } from "@/components/ui/status";
import { useResource } from "@/lib/itineraries/use-resource";
import { asHotel, type Hotel } from "@/lib/hotels/contracts";

/**
 * Every moderator page works on the hotel from GET /hotels/assigned, never on an id from
 * the URL, so a moderator cannot even try to open another provider's hotel. The backend
 * still checks the assignment on every write.
 */
export function AssignedHotel({ children }: { children: (hotel: Hotel, refresh: () => void) => ReactNode }) {
  const hotel = useResource("/hotels/assigned", asHotel);
  if (hotel.loading) return <Skeleton label="Loading your hotel" />;
  if (hotel.error || !hotel.value) return <PageState title="Your hotel couldn’t be loaded"
    description={hotel.error.includes("assignment") ? "Your account isn’t assigned to a hotel yet. Ask an administrator to link it." : hotel.error}
    action={<Button onClick={hotel.refresh}>Try again</Button>} />;
  return <>
    {!hotel.value.active && <Alert tone="error" title="This hotel is deactivated">
      An administrator deactivated {hotel.value.name}. It is hidden from search and can’t take new bookings; existing reservations stay valid.
    </Alert>}
    {children(hotel.value, hotel.refresh)}
  </>;
}

export function ModeratorHeading({ title, hotel, children }: { title: string; hotel?: Hotel; children?: ReactNode }) {
  return <header className="admin-heading"><p className="eyebrow">{hotel ? hotel.name : "Hotel workspace"}</p><h1>{title}</h1>{children && <p className="muted">{children}</p>}</header>;
}
