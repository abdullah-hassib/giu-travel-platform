import styles from "@/app/hotels/hotels.module.css";
import { plural } from "@/lib/hotels/contracts";

export function Stars({ count }: { count: number }) {
  return <span className={styles.stars} aria-label={`${count}-star hotel`} title={`${count}-star hotel`}>
    <span aria-hidden="true">{"★".repeat(count)}</span><span aria-hidden="true" className={styles.starsOff}>{"★".repeat(5 - count)}</span>
  </span>;
}

export function RatingLine({ average, count }: { average: number | null; count: number }) {
  if (average === null || count === 0) return <span className={styles.rating}>No guest ratings yet</span>;
  return <span className={styles.rating}><b>{average.toFixed(1)}</b> / 5 · {plural(count, "rating")}</span>;
}

export function HotelPhoto({ url, name }: { url: string | null | undefined; name: string }) {
  // Uploaded images are public /api/media URLs served by NestJS (GEN-08).
  // eslint-disable-next-line @next/next/no-img-element
  return url ? <img className={styles.photo} src={url} alt={`${name} photo`} loading="lazy" />
    : <div className={styles.photoFallback} aria-hidden="true">{name.charAt(0).toUpperCase()}</div>;
}

export function BookingStatus({ status }: { status: string }) {
  return <span className={styles.status} data-status={status}>{status}</span>;
}
