import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot } from "@/lib/billing";
import { getStripeClient } from "@/lib/stripe";
import { syncSubscriptionRecord } from "@/lib/billing-sync";

export const runtime = "nodejs";

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "billing_entitlement", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const billing = await getBillingSnapshot(supabase, user.id);
    if (billing.planTier === "pro") {
      return NextResponse.json({ planTier: "pro", proEnabled: true, source: "db" });
    }

    if (!billing.stripeSubscriptionId) {
      return NextResponse.json({
        planTier: "starter",
        proEnabled: false,
        source: "db"
      });
    }

    assertRequiredEnv(["stripeSecretKey", "stripeProPriceId"]);
    const stripe = getStripeClient();
    const subscription = await stripe.subscriptions.retrieve(
      billing.stripeSubscriptionId,
      { expand: ["items.data.price"] }
    );

    const firstItem = subscription.items.data[0];
    const currentPriceId =
      typeof firstItem?.price === "string"
        ? firstItem.price
        : (firstItem?.price?.id ?? "");

    const livePro =
      currentPriceId === env.stripeProPriceId ||
      subscription.metadata?.plan_tier === "pro";

    if (livePro) {
      await syncSubscriptionRecord(subscription.id);
      return NextResponse.json({
        planTier: "pro",
        proEnabled: true,
        source: "stripe"
      });
    }

    return NextResponse.json({
      planTier: "starter",
      proEnabled: false,
      source: "stripe"
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not resolve plan entitlement.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
