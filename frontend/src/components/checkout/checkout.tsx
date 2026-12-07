"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/api/client";
import { ApiError, errorMessage } from "@/lib/api/errors";
import { useAuth } from "@/lib/auth/session-provider";
import { loadCheckout } from "@/lib/checkout/api";
import { parseAttempt, parseReview, type BookingType, type CheckoutSnapshot } from "@/lib/checkout/contracts";
import { checkoutReturn } from "@/lib/checkout/navigation";
import { canPay, checkSnapshot, usd } from "@/lib/checkout/state";
import { checkoutKey } from "@/lib/checkout/stripe";
import { Button, LinkButton } from "../ui/button";
import { Alert, PageState } from "../ui/status";
import { PolicyDetails } from "./policy-review";
import { PaymentSummary } from "./payment-summary";
import { StripePaymentForm } from "./stripe-payment-form";

export function CheckoutSession({ type, bookingId }: { type: BookingType; bookingId: string }) {
  const { user } = useAuth();
  return user ? <Checkout key={`${user.id}:${type}:${bookingId}`} type={type} bookingId={bookingId} /> : null;
}
function Checkout({ type, bookingId }: { type: BookingType; bookingId: string }) {
  const returnTo = checkoutReturn(useSearchParams().get("returnTo"));
  const [snapshot, setSnapshot] = useState<CheckoutSnapshot | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [pending, setPending] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const active = useRef(true);
  const locked = useRef(false);
  const paymentId = useRef<string | undefined>(undefined);
  const generation = useRef(0);
  const reviewedToken = useRef<string | undefined>(undefined);
  const refresh = useCallback(async (signal?: AbortSignal) => {
    const current = ++generation.current;
    try {
      const value = await loadCheckout(type, bookingId, paymentId.current, signal);
      if (active.current && current === generation.current && !signal?.aborted) {
        if (reviewedToken.current && value.review.policyToken !== reviewedToken.current) { setSecret(null); setAccepted(false); setNotice("The policies changed. Review and accept them again before paying."); }
        reviewedToken.current = value.review.policyToken; setSnapshot(value); setError("");
      }
      return value;
    } catch (failure) {
      if (active.current && current === generation.current && !signal?.aborted) { setError(errorMessage(failure)); setSecret(null); setAccepted(false); }
      throw failure;
    }
  }, [type, bookingId]);
  useEffect(() => {
    active.current = true;
    const controller = new AbortController();
    const invalidate = () => { generation.current++; };
    void refresh(controller.signal).catch(() => undefined);
    return () => { active.current = false; invalidate(); controller.abort(); };
  }, [refresh]);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const expired = !!snapshot && snapshot.booking.status === "Pending Payment" && Date.parse(snapshot.booking.holdExpiresAt ?? "") <= now;
  useEffect(() => {
    if (expired && !confirming) queueMicrotask(() => { if (active.current) { setSecret(null); setAccepted(false); } });
  }, [expired, confirming]);
  const pendingPayment = snapshot?.payment?.fulfillment === "pending";
  const currentPaymentId = snapshot?.payment?.id;
  useEffect(() => {
    if (!currentPaymentId || !pendingPayment || confirming || pending || error) return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    const poll = async () => {
      try { await refresh(); } catch { return; }
      if (!stopped && ++count < 20) timer = setTimeout(poll, 3000);
    };
    timer = setTimeout(poll, 3000);
    return () => { stopped = true; clearTimeout(timer); };
  }, [currentPaymentId, pendingPayment, confirming, pending, error, refresh]);

  async function begin(retry = false) {
    if (locked.current || confirming || !snapshot || !accepted || expired) return;
    locked.current = true; generation.current++; setPending(true); setError(""); setSecret(null); setNotice("");
    try {
      const latest = await loadCheckout(type, bookingId, paymentId.current);
      if (latest.review.policyToken !== snapshot.review.policyToken || !canPay(latest.booking, latest.payment)) {
        setSnapshot(latest); setAccepted(false); throw new Error("The booking, policies or hold changed. Review them again before paying.");
      }
      const review = parseReview(await api.request<unknown>(`/bookings/${type}/${bookingId}/accept-policies`, { method: "POST", json: { accepted: true, policyToken: latest.review.policyToken } }));
      if (!review.accepted || review.policyToken !== latest.review.policyToken) throw new Error("Policy acceptance changed. Review again before paying.");
      checkSnapshot({ ...latest, review }, type, bookingId);
      const result = parseAttempt(await api.request<unknown>(retry && paymentId.current ? `/payments/${paymentId.current}/retry` : "/payments", {
        method: "POST", json: retry ? {} : { bookingType: type, bookingId },
      }));
      const current = checkSnapshot({ ...latest, review, payment: result.payment }, type, bookingId);
      if (paymentId.current && result.payment.id !== paymentId.current) throw new Error("The service returned a different payment. Refresh before continuing.");
      if (!active.current) return;
      paymentId.current = result.payment.id; setSnapshot(current);
      if (canPay(current.booking, current.payment)) setSecret(result.clientSecret);
      setNotice(result.clientSecret && canPay(current.booking, current.payment) ? "Policies accepted. Complete the secure test payment below." : "Payment is being reconciled. Refresh for the backend booking result.");
    } catch (failure) {
      if (!active.current) return;
      setError(errorMessage(failure)); setAccepted(false); setSecret(null);
      if (failure instanceof ApiError && failure.status === 409) {
        try { const latest = await loadCheckout(type, bookingId, paymentId.current); if (active.current) setSnapshot(latest); } catch { /* Keep denial; never continue with stale acceptance. */ }
      }
    } finally { locked.current = false; if (active.current) setPending(false); }
  }
  async function beforeConfirm(): Promise<boolean> {
    generation.current++;
    try {
      const latest = await loadCheckout(type, bookingId, paymentId.current);
      if (!active.current) return false;
      setSnapshot(latest);
      if (!canPay(latest.booking, latest.payment) || !latest.review.accepted || latest.review.policyToken !== snapshot?.review.policyToken) {
        setSecret(null); setAccepted(false); setError("This booking can no longer be paid with the reviewed terms. Refresh its status."); return false;
      }
      return true;
    } catch (failure) { if (active.current) { setSecret(null); setError(errorMessage(failure)); } return false; }
  }
  async function finished(message?: string) {
    if (!active.current) return;
    setSecret(null); setNotice(message ?? "The payment attempt finished. Checking the backend booking result…");
    try { await refresh(); } catch { /* Error is displayed by refresh. */ }
  }
  if (!snapshot) return <PageState loading={!error} title={error ? "Checkout is unavailable" : "Loading your booking…"} description={error || undefined}
    action={error ? <><Button onClick={() => void refresh().catch(() => undefined)}>Try again</Button><LinkButton href={returnTo} variant="secondary">Back</LinkButton></> : undefined} />;
  const payable = canPay(snapshot.booking, snapshot.payment, now);
  return <div className="container checkout-page"><p className="eyebrow">One checkout for your journey</p><h1>Review &amp; pay</h1><p className="lead">{type === "flight" ? "Flight" : "Hotel"} booking · {snapshot.booking.reference ?? bookingId}</p>
    <div className="checkout-grid"><div className="checkout-main">
      {error && <Alert tone="error">{error}</Alert>}{notice && <Alert>{notice}</Alert>}
      {snapshot.payment && <PaymentSummary payment={snapshot.payment} booking={snapshot.booking} />}
      {!snapshot.payment && snapshot.booking.status !== "Pending Payment" && <Alert title={`Booking status: ${snapshot.booking.status}`}>This booking is not payable. Its status comes from the backend.</Alert>}
      {(expired || snapshot.booking.status === "Expired") && <Alert title="The hold has expired">Do not submit another payment. Refresh for any pending settlement or late-payment refund.</Alert>}
      <PolicyDetails review={snapshot.review} />
      {snapshot.booking.status === "Pending Payment" && <section className="checkout-panel"><h2>Accept and continue</h2>
        <label className="checkout-consent"><input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} disabled={pending || confirming || expired || !!secret || !snapshot.review.canAccept} />I accept the displayed cancellation and {type === "flight" ? "baggage" : "hotel check-in/check-out"} policies for this booking.</label>
        {!checkoutKey && <Alert tone="error">Secure test checkout is unavailable. Please contact the platform administrator.</Alert>}
        {!secret && payable && <Button pending={pending} disabled={!accepted || !checkoutKey || confirming || !!error || !snapshot.review.canAccept} onClick={() => void begin(!!snapshot.payment)}>{snapshot.payment ? "Reconcile and retry payment" : "Continue to secure payment"}</Button>}
        {secret && (payable || confirming) && <StripePaymentForm key={snapshot.payment?.id} clientSecret={secret} disabled={!payable || pending || !!error} beforeConfirm={beforeConfirm} onBusy={setConfirming} onFinished={finished} />}
      </section>}
    </div><aside className="checkout-panel checkout-sidebar"><h2>Booking summary</h2><strong className="checkout-total">{usd(snapshot.review.amountMinor)} <small>USD</small></strong>
      <p>Status: {snapshot.booking.status}</p><p>Hold deadline: <time dateTime={snapshot.review.holdExpiresAt}>{new Date(snapshot.review.holdExpiresAt).toUTCString()}</time></p><p className="muted">The hold is never extended by this page. A bank payment result alone does not confirm your booking.</p>
      <div className="actions"><Button variant="secondary" disabled={pending || confirming} onClick={() => { setSecret(null); setAccepted(false); void refresh().catch(() => undefined); }}>Refresh status</Button><LinkButton href={returnTo} variant="quiet">Back to your journey</LinkButton></div>
      {snapshot.payment && <Link className="text-link" href={`/payments/${snapshot.payment.id}`}>Open payment status ↗</Link>}
    </aside></div></div>;
}
