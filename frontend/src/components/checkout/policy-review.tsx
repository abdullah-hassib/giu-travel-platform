import type { PolicyReview } from "@/lib/checkout/contracts";
import { usd } from "@/lib/checkout/state";

export function PolicyDetails({ review }: { review: PolicyReview }) {
  return <section className="checkout-panel" aria-labelledby="policy-title"><h2 id="policy-title">Review your booking policies</h2>
    <h3>Cancellation policy</h3>{review.policies.cancellation.length ? <ul>{[...review.policies.cancellation].sort((a, b) => b.daysBefore - a.daysBefore).map((tier) => <li key={tier.daysBefore}>At least {tier.daysBefore} days before departure/check-in: {tier.refundPercent}% refund.</li>)}</ul> : <p>No cancellation refund tiers apply.</p>}
    <p className="muted">The highest threshold that does not exceed the remaining days applies. If no tier applies, the refund is 0%.</p>
    {review.policies.type === "hotel" ? <dl className="checkout-facts"><div><dt>Check-in</dt><dd>{review.policies.checkInTime} (hotel local time)</dd></div><div><dt>Check-out</dt><dd>{review.policies.checkOutTime} (hotel local time)</dd></div></dl> : <><h3>Baggage allowance</h3>{review.policies.baggage.map((bag) => <div className="baggage-row" key={bag.segmentId}><strong>{bag.cabin} · segment {bag.segmentId}</strong><p>{bag.freeBagCount} free bags; maximum {bag.maxWeightKg} kg per bag.</p><p>Extra baggage: {usd(bag.extraBagPriceMinor)} per bag, up to {bag.maxExtraBags} bags.</p></div>)}</>}
  </section>;
}
