import Stripe from "stripe";
import { assertRequiredEnv, env } from "@/lib/env";

let stripeClient: Stripe | null = null;

export function getStripeClient() {
  assertRequiredEnv(["stripeSecretKey"]);

  if (!stripeClient) {
    stripeClient = new Stripe(env.stripeSecretKey);
  }

  return stripeClient;
}
