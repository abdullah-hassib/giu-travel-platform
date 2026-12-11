"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { StripeError } from "@stripe/stripe-js";
import { stripeForCheckout } from "@/lib/checkout/stripe";
import { Button } from "../ui/button";
import { Alert } from "../ui/status";

interface Props { clientSecret: string; disabled: boolean; beforeConfirm: () => Promise<boolean>; onBusy: (busy: boolean) => void; onFinished: (message?: string) => Promise<void> }
function safeStripeMessage(error: StripeError): string {
  if (error.type === "validation_error") return "Check the payment details in the secure form.";
  if (error.type === "card_error") return "Stripe declined this payment. Check your test payment details or use a different test card.";
  return "Stripe could not complete this attempt. Check the backend payment status before trying again.";
}
function SecureForm({ disabled, beforeConfirm, onBusy, onFinished }: Omit<Props, "clientSecret">) {
  const stripe = useStripe();
  const elements = useElements();
  const locked = useRef(false);
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (ready || error) return;
    const timer = window.setTimeout(() => setSlow(true), 15000);
    return () => window.clearTimeout(timer);
  }, [ready, error]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || disabled || !ready || !stripe || !elements) return;
    locked.current = true; setPending(true); setError(""); onBusy(true);
    try {
      const validation = await elements.submit();
      if (validation.error) { setError(safeStripeMessage(validation.error)); return; }
      if (!await beforeConfirm()) return;
      // Current backend permits cards only. No return_url: never put a client
      // secret into an application URL. Stripe handles card authentication.
      const result = await stripe.confirmPayment({ elements, redirect: "if_required" });
      if (result.error) {
        setError(safeStripeMessage(result.error));
        if (result.error.type === "validation_error") return;
      }
      await onFinished(result.error ? safeStripeMessage(result.error) : undefined); // Refetch backend; ignore the client PaymentIntent as proof.
    } catch {
      setError("Payment submission could not be verified. Refresh the backend status before trying again.");
      await onFinished();
    } finally { locked.current = false; setPending(false); onBusy(false); }
  }
  return <form className="form-stack" onSubmit={submit} aria-label="Secure test payment" aria-busy={pending}>
    <p>Your card details stay inside Stripe’s secure payment form. Use test-mode payment details only.</p>
    {error && <Alert tone="error">{error}</Alert>}
    <PaymentElement
      onReady={() => { setReady(true); setSlow(false); }}
      onLoadError={({ error: loadError }) => {
        // The Stripe-hosted fields sometimes fail before card entry is possible.
        // Record only non-secret diagnostic fields; never log client secrets or card data.
        console.error("[checkout] Stripe PaymentElement failed to load", {
          type: loadError.type, code: loadError.code, message: loadError.message,
        });
        setReady(false);
        setError("Stripe's secure card fields could not load. Check the browser console and network, then refresh checkout.");
      }}
    />
    {!ready && !error && <p role="status">{slow ? "Stripe’s secure card fields are taking longer than expected. Check for blocked Stripe requests or browser extensions; refresh checkout if they never appear." : "Loading Stripe’s secure form…"}</p>}
    <Button type="submit" disabled={disabled || !ready || !stripe || !elements} pending={pending}>{pending ? "Submitting payment…" : "Pay with Stripe (test mode)"}</Button>
  </form>;
}
export function StripePaymentForm({ clientSecret, ...props }: Props) {
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => { let active = true; void stripeForCheckout().then((stripe) => { if (active && !stripe) setUnavailable(true); }); return () => { active = false; }; }, []);
  if (unavailable) return <Alert tone="error">Stripe could not load. Refresh checkout to reconcile this payment before trying again.</Alert>;
  return <Elements stripe={stripeForCheckout()} options={{ clientSecret, appearance: { theme: "stripe", variables: { colorPrimary: "#bd2828", borderRadius: "7px" } } }}><SecureForm {...props} /></Elements>;
}
