import Link from "next/link";
import type { Booking, Payment, Refund } from "@/lib/checkout/contracts";
import { settlementConfirmed, usd } from "@/lib/checkout/state";
import { Alert } from "../ui/status";

const reasons: Record<Refund["reason"], string> = { user_cancellation: "Traveler cancellation", provider_cancellation: "Provider cancellation", late_payment: "Payment received after expiry" };
export function RefundSummary({ refund }: { refund: Refund }) {
  return <section className="checkout-panel refund-summary"><h2>Refund status</h2><dl className="checkout-facts"><div><dt>Amount</dt><dd>{usd(refund.amountMinor)} USD</dd></div><div><dt>Status</dt><dd>{refund.status}</dd></div><div><dt>Reason</dt><dd>{reasons[refund.reason]}</dd></div><div><dt>Refund reference</dt><dd>{refund.id}</dd></div></dl>
    <p className="muted">{refund.status === "Pending" ? "The backend is processing this refund. Refresh for its latest result." : refund.status === "Failed" ? "This refund has not completed. Contact support if it remains failed." : "The backend reports this refund as completed."}</p>
  </section>;
}
export function PaymentSummary({ payment, booking }: { payment: Payment; booking: Booking }) {
  const confirmed = settlementConfirmed(payment, booking);
  return <section className="checkout-panel" aria-labelledby="payment-title"><h2 id="payment-title">Payment status</h2>
    <Alert tone={confirmed ? "success" : "info"} title={confirmed ? "Booking confirmed by the backend" : payment.fulfillment === "expired" || booking.status === "Expired" ? "Booking hold expired" : booking.status === "Cancelled" ? "Booking cancelled" : "Awaiting backend confirmation"}>
      {confirmed ? "The payment settlement and booking state agree." : payment.fulfillment === "expired" ? "This booking cannot be paid again. Any late payment is handled by the backend refund process." : "Stripe client results do not confirm a booking. The backend must settle the verified payment first."}
    </Alert>
    <dl className="checkout-facts"><div><dt>Authorized amount</dt><dd>{usd(payment.amountMinor)} USD</dd></div><div><dt>Payment state</dt><dd>{payment.status}</dd></div><div><dt>Fulfillment</dt><dd>{payment.fulfillment}</dd></div><div><dt>Booking state</dt><dd>{booking.status}</dd></div><div><dt>Payment reference</dt><dd>{payment.id}</dd></div></dl>
    {payment.refunds.length > 0 && <><h3>Refunds</h3><ul>{payment.refunds.map((refund) => <li key={refund.id}><Link className="text-link" href={`/refunds/${refund.id}`}>{usd(refund.amountMinor)} USD · {refund.status} · {reasons[refund.reason]}</Link></li>)}</ul></>}
  </section>;
}
