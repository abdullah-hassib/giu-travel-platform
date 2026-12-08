"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api/client";
import { errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { parseBooking, parsePayment, parseRefund, type Booking, type Payment, type Refund } from "@/lib/checkout/contracts";
import { bookingApiPath, checkoutPath } from "@/lib/checkout/navigation";
import { canPay } from "@/lib/checkout/state";
import { Button, LinkButton } from "../ui/button";
import { PageState } from "../ui/status";
import { PaymentSummary, RefundSummary } from "./payment-summary";

export function OwnedStatus({ kind, id }: { kind: "payment" | "refund"; id: string }) {
  const { user } = useAuth();
  return user ? <Status key={`${user.id}:${kind}:${id}`} kind={kind} id={id} /> : null;
}
function Status({ kind, id }: { kind: "payment" | "refund"; id: string }) {
  const [data, setData] = useState<{ payment: Payment; booking: Booking } | { refund: Refund } | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const active = useRef(true);
  const load = useCallback(async (signal?: AbortSignal) => {
    if (locked.current) return;
    locked.current = true;
    try {
      let value: NonNullable<typeof data>;
      if (kind === "refund") {
        const refund = parseRefund(await api.request<unknown>(`/refunds/${id}`, { signal }));
        if (refund.id !== id) throw new Error("The service returned a different refund.");
        value = { refund };
      } else {
        const payment = parsePayment(await api.request<unknown>(`/payments/${id}`, { signal }));
        if (payment.id !== id) throw new Error("The service returned a different payment.");
        const booking = parseBooking(await api.request<unknown>(bookingApiPath(payment.bookingType, payment.bookingId), { signal }), payment.bookingType);
        if (booking.id !== payment.bookingId || booking.amountMinor !== payment.amountMinor) throw new Error("Payment and booking details no longer agree. Refresh before continuing.");
        value = { payment, booking };
      }
      if (active.current && !signal?.aborted) { setData(value); setError(""); }
    } catch (failure) { if (active.current && !signal?.aborted) { setError(errorMessage(failure)); setData(null); } }
    finally { locked.current = false; if (active.current) setPending(false); }
  }, [kind, id]);
  useEffect(() => { active.current = true; const controller = new AbortController(); queueMicrotask(() => { if (!controller.signal.aborted) void load(controller.signal); }); return () => { active.current = false; controller.abort(); }; }, [load]);
  const waiting = data && ("refund" in data ? data.refund.status === "Pending" : data.payment.fulfillment === "pending");
  useEffect(() => {
    if (!waiting) return;
    let count = 0;
    const timer = setInterval(() => { if (++count <= 20 && document.visibilityState === "visible") void load(); else if (count > 20) clearInterval(timer); }, 3000);
    return () => clearInterval(timer);
  }, [waiting, load]);
  if (error || !data) return <PageState title={error ? `${kind === "payment" ? "Payment" : "Refund"} status is unavailable` : "Loading your status…"} description={error || undefined} loading={!error}
    action={error ? <><Button onClick={() => void load()}>Try again</Button><LinkButton href="/my" variant="secondary">My workspace</LinkButton></> : undefined} />;
  return <div className="container checkout-page"><p className="eyebrow">Your journey · verified by the backend</p><h1>{kind === "refund" ? "Refund" : "Payment"} status</h1>
    {"refund" in data ? <RefundSummary refund={data.refund} /> : <PaymentSummary payment={data.payment} booking={data.booking} />}
    <div className="actions"><Button variant="secondary" pending={pending} onClick={() => { setPending(true); void load(); }}>Refresh status</Button>
      {"payment" in data && canPay(data.booking, data.payment) && <LinkButton href={checkoutPath(data.payment.bookingType, data.payment.bookingId)}>Return to checkout</LinkButton>}<LinkButton href="/my" variant="quiet">My workspace</LinkButton></div>
  </div>;
}
