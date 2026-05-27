import type Stripe from "stripe";
import { env } from "@/lib/env";
import { getStripeClient } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";

type BillingPhase = "trial" | "intro" | "standard" | "canceled";
type PlanTier = "starter" | "pro";

function phaseFromSubscription(subscription: Stripe.Subscription): BillingPhase {
  if (subscription.status === "canceled" || subscription.status === "unpaid") {
    return "canceled";
  }

  if (subscription.status === "trialing") {
    return "trial";
  }

  const planTier = subscription.metadata?.plan_tier;
  if (planTier === "pro") return "standard";
  if (planTier === "starter") return "intro";

  const firstItem = subscription.items.data[0];
  if (firstItem?.price?.id === env.stripeProPriceId) return "standard";
  return "intro";
}

function planTierFromSubscription(subscription: Stripe.Subscription): PlanTier {
  const firstItem = subscription.items.data[0];
  if (firstItem?.price?.id === env.stripeProPriceId) return "pro";
  if (firstItem?.price?.id === env.stripeStarterPriceId) return "starter";

  const planTier = subscription.metadata?.plan_tier;
  if (planTier === "pro") return "pro";
  if (planTier === "starter") return "starter";
  return "starter";
}

function resolvePeriodEnd(subscription: Stripe.Subscription) {
  const topLevel = (subscription as unknown as { current_period_end?: number })
    .current_period_end;
  const itemLevel = subscription.items.data[0]?.current_period_end;
  const epoch = topLevel ?? itemLevel;
  return epoch ? new Date(epoch * 1000).toISOString() : null;
}

export async function syncSubscriptionRecord(subscriptionId: string) {
  const stripe = getStripeClient();
  const supabaseAdmin = createAdminClient();

  const subscription = await stripe.subscriptions.retrieve(subscriptionId, {
    expand: ["customer", "items.data.price"]
  });

  const customer =
    typeof subscription.customer === "string" ? null : subscription.customer;
  const customerEmail =
    customer && "deleted" in customer
      ? subscription.metadata?.user_email?.trim() ?? ""
      : customer?.email ?? subscription.metadata?.user_email?.trim() ?? "";
  const metadataUserId = subscription.metadata?.user_id?.trim() ?? "";
  const customerId =
    typeof subscription.customer === "string"
      ? subscription.customer
      : customer?.id ?? "";
  const { data: existingRow } = await supabaseAdmin
    .from("billing_subscriptions")
    .select("user_id")
    .eq("stripe_subscription_id", subscription.id)
    .maybeSingle();
  const existingUserId =
    typeof existingRow?.user_id === "string" ? existingRow.user_id.trim() : "";
  const resolvedUserId = metadataUserId || existingUserId || null;

  const row = {
    user_id: resolvedUserId,
    stripe_subscription_id: subscription.id,
    stripe_customer_id: customerId,
    customer_email: customerEmail,
    plan_tier: planTierFromSubscription(subscription),
    status: subscription.status,
    phase: phaseFromSubscription(subscription),
    current_period_end: resolvePeriodEnd(subscription),
    updated_at: new Date().toISOString()
  };

  const { error } = await supabaseAdmin
    .from("billing_subscriptions")
    .upsert(row, { onConflict: "stripe_subscription_id" });

  if (error) {
    throw new Error(`Supabase upsert failed: ${error.message}`);
  }

  return row;
}

export async function syncSubscriptionFromCheckoutSession(
  checkoutSessionId: string,
  expectedUserId?: string
) {
  const stripe = getStripeClient();
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, {
    expand: ["subscription"]
  });

  const metadataUserId = session.metadata?.user_id?.trim() ?? "";
  if (expectedUserId && metadataUserId && metadataUserId !== expectedUserId) {
    throw new Error("Checkout session does not belong to this user.");
  }

  const subscriptionId =
    typeof session.subscription === "string"
      ? session.subscription
      : session.subscription?.id ?? null;

  if (!subscriptionId) return null;
  const synced = await syncSubscriptionRecord(subscriptionId);

  if (expectedUserId && !synced.user_id) {
    const supabaseAdmin = createAdminClient();
    const patched = {
      ...synced,
      user_id: expectedUserId,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabaseAdmin
      .from("billing_subscriptions")
      .upsert(patched, { onConflict: "stripe_subscription_id" });
    if (!error) return patched;
  }

  return synced;
}
