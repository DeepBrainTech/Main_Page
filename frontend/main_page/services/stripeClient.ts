import { loadStripe, type Stripe } from "@stripe/stripe-js";

const stripePublishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;
export const stripePromise: Promise<Stripe | null> | null = stripePublishableKey ? loadStripe(stripePublishableKey) : null;
