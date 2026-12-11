import { loadStripe } from "@stripe/stripe-js/pure";
import type { Stripe } from "@stripe/stripe-js";

export function testPublishableKey(value: string | undefined): string | null {
  return value && /^pk_test_[A-Za-z\d]+$/.test(value) ? value : null;
}
export const checkoutKey = testPublishableKey(process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY);
let stripePromise: Promise<Stripe | null> | undefined;
export function stripeForCheckout(): Promise<Stripe | null> {
  if (!checkoutKey) return Promise.resolve(null);
  stripePromise ??= loadStripe(checkoutKey).catch(() => {
    // Log a fixed diagnostic without provider-supplied error text.
    console.error("[checkout] Stripe.js initialization failed");
    return null;
  });
  return stripePromise;
}
