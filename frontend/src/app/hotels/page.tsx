import { Suspense } from "react";
import { Skeleton } from "@/components/ui/status";
import { HotelSearch } from "./hotel-search";
import styles from "./hotels.module.css";

export const metadata = { title: "Hotels" };

// Static shell; the search itself runs in the browser against live availability (dynamic, no cache).
export default function HotelsPage() {
  return <div className={`container ${styles.page}`}>
    <header className={styles.masthead}>
      <div><p className="eyebrow">Stays · Hotels</p><h1>A room for the night.<br /><em>A view for the morning.</em></h1></div>
      <p>Search hotels by country or city. Only rooms that are free for every night of your stay are counted.</p>
    </header>
    <Suspense fallback={<Skeleton label="Loading hotel search" />}><HotelSearch /></Suspense>
  </div>;
}
