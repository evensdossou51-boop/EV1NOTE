import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot } from "@/lib/billing";
import { getStripeClient } from "@/lib/stripe";
import { syncSubscriptionRecord } from "@/lib/billing-sync";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "billing_upgrade_preview", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    assertRequiredEnv(["stripeSecretKey", "stripeProPriceId"]);
    const billing = await getBillingSnapshot(supabase, user.id);

    if (billing.planTier === "pro") {
      return NextResponse.json({
        alreadyPro: true,
        requiresCheckout: false,
        amountDueNow: 0,
        currency: "usd",
        prorationDate: Math.floor(Date.now() / 1000)
      });
    }

    if (!billing.stripeSubscriptionId) {
      return NextResponse.json({
        alreadyPro: false,
        requiresCheckout: true,
        amountDueNow: null,
        currency: null,
        prorationDate: Math.floor(Date.now() / 1000)
      });
    }

    const stripe = getStripeClient();
    const subscription = await stripe.subscriptions.retrieve(
      billing.stripeSubscriptionId,
      {
        expand: ["items.data.price", "customer"]
      }
    );

    const item = subscription.items.data[0];
    if (!item) {
      return NextResponse.json(
        { error: "No active subscription item found for upgrade." },
        { status: 400 }
      );
    }

    const currentPriceId =
      typeof item.price === "string" ? item.price : (item.price?.id ?? "");
    if (currentPriceId === env.stripeProPriceId) {
      await syncSubscriptionRecord(subscription.id);
      return NextResponse.json({
        alreadyPro: true,
        requiresCheckout: false,
        amountDueNow: 0,
        currency: "usd",
        prorationDate: Math.floor(Date.now() / 1000)
      });
    }

    const customerId =
      typeof subscription.customer === "string"
        ? subscription.customer
        : subscription.customer?.id;
    const prorationDate = Math.floor(Date.now() / 1000);

    let amountDueNow: number | null = null;
    let currency: string | null = null;

    if (customerId) {
      try {
        const preview = await (stripe.invoices as any).retrieveUpcoming({
          customer: customerId,
          subscription: subscription.id,
          subscription_items: [{ id: item.id, price: env.stripeProPriceId }],
          subscription_proration_behavior: "always_invoice",
          subscription_proration_date: prorationDate
        });
        amountDueNow =
          typeof preview.amount_due === "number" ? preview.amount_due : null;
        currency = preview.currency ?? null;
      } catch {
        amountDueNow = null;
        currency = null;
      }
    }

    const periodEndEpoch = (subscription as unknown as { current_period_end?: number })
      .current_period_end;

    return NextResponse.json({
      alreadyPro: false,
      requiresCheckout: false,
      amountDueNow,
      currency,
      prorationDate,
      currentPeriodEnd:
        typeof periodEndEpoch === "number"
          ? new Date(periodEndEpoch * 1000).toISOString()
          : billing.currentPeriodEnd,
      trialing: subscription.status === "trialing"
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not preview the Pro upgrade.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
