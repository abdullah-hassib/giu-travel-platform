import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe } from "@stripe/stripe-js";

export function testPublishableKey(value: string | undefined): string | null {
  return value && /^pk_test_[A-Za-z\d]+$/.test(value) ? value : null;
}
export const checkoutKey = testPublishableKey(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
let stripePromise: Promise<Stripe | null> | undefined;
export function stripeForCheckout(): Promise<Stripe | null> {
  if (!checkoutKey) return Promise.resolve(null);
  stripePromise ??= loadStripe(checkoutKey).catch((error: unknown) => {
    // Preserve a safe reason when hosted Stripe.js fails; do not log the key or payment data.
    console.error("[checkout] Stripe.js initialization failed", error instanceof Error ? error.message : "unknown error");
    return null;
  });
  return stripePromise;
}
