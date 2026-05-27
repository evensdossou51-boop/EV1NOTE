import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot } from "@/lib/billing";
import { getStripeClient } from "@/lib/stripe";
import { syncSubscriptionRecord } from "@/lib/billing-sync";
import { recordDisclaimerAcceptance } from "@/lib/legal-consent";

export const runtime = "nodejs";

function resolveOrigin(request: NextRequest) {
  if (env.appBaseUrl) {
    return env.appBaseUrl;
  }

  const originHeader = request.headers.get("origin");
  if (originHeader) {
    try {
      const parsed = new URL(originHeader);
      if (parsed.hostname && parsed.hostname !== "0.0.0.0") {
        return parsed.origin;
      }
    } catch {
      // Ignore invalid origin header.
    }
  }

  const forwardedHost = request.headers.get("x-forwarded-host");
  const host = forwardedHost || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (host && !host.startsWith("0.0.0.0")) {
    return `${proto}://${host}`;
  }

  if (request.nextUrl.hostname === "0.0.0.0") {
    return "http://localhost:3000";
  }

  return request.nextUrl.origin;
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "billing_upgrade", maxRequests: 12, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    assertRequiredEnv(["stripeSecretKey", "stripeProPriceId"]);
    const body = (await request.json().catch(() => ({}))) as {
      acceptBillingChanges?: boolean;
      prorationDate?: number;
    };

    if (!body.acceptBillingChanges) {
      return NextResponse.json(
        { error: "Please accept billing changes before upgrading." },
        { status: 400 }
      );
    }

    const rawForwardedFor = request.headers.get("x-forwarded-for");
    const ipAddress = rawForwardedFor
      ? rawForwardedFor.split(",")[0]?.trim() ?? null
      : null;
    const userAgent = request.headers.get("user-agent");

    await recordDisclaimerAcceptance({
      supabase,
      userId: user.id,
      disclaimerKey: "billing_upgrade",
      disclaimerVersion: "v1",
      disclaimerText:
        "I accept billing changes and authorize EasyNote to process my plan upgrade and any applicable prorated charges.",
      context: {
        acceptBillingChanges: true,
        prorationDate:
          typeof body.prorationDate === "number" ? body.prorationDate : null
      },
      ipAddress,
      userAgent
    });

    const billing = await getBillingSnapshot(supabase, user.id);
    if (billing.planTier === "pro") {
      return NextResponse.json({
        updated: true,
        planTier: "pro",
        message: "Your account is already on Pro."
      });
    }

    const stripe = getStripeClient();
    const origin = resolveOrigin(request);

    if (!billing.stripeSubscriptionId) {
      const session = await stripe.checkout.sessions.create({
        mode: "subscription",
        line_items: [{ price: env.stripeProPriceId, quantity: 1 }],
        success_url: `${origin}/welcome?subscription=started&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/settings`,
        customer_email: user.email ?? undefined,
        allow_promotion_codes: true,
        subscription_data: {
          metadata: {
            app: "easynote",
            plan_tier: "pro",
            user_id: user.id,
            user_email: user.email ?? ""
          }
        },
        metadata: {
          app: "easynote",
          plan_tier: "pro",
          user_id: user.id,
          user_email: user.email ?? ""
        }
      });

      if (!session.url) {
        return NextResponse.json(
          { error: "Stripe checkout URL missing in response." },
          { status: 500 }
        );
      }

      return NextResponse.json({ url: session.url, requiresRedirect: true });
    }

    const subscription = await stripe.subscriptions.retrieve(
      billing.stripeSubscriptionId,
      {
        expand: ["items.data.price", "latest_invoice.payment_intent"]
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
      return NextResponse.json({
        updated: true,
        planTier: "pro",
        message: "Your account is already on Pro."
      });
    }

    const updated = await stripe.subscriptions.update(subscription.id, {
      metadata: {
        ...(subscription.metadata ?? {}),
        app: "easynote",
        plan_tier: "pro",
        user_id: user.id,
        user_email: user.email ?? ""
      },
      items: [{ id: item.id, price: env.stripeProPriceId }],
      proration_behavior: "always_invoice",
      payment_behavior: "pending_if_incomplete",
      ...(typeof body.prorationDate === "number" && body.prorationDate > 0
        ? { proration_date: Math.floor(body.prorationDate) }
        : {})
    });

    await syncSubscriptionRecord(updated.id);

    return NextResponse.json({
      updated: true,
      planTier: "pro",
      status: updated.status,
      pendingUpdate: Boolean(updated.pending_update),
      message: updated.pending_update
        ? "Upgrade started. Payment is processing. If needed, complete payment in Stripe."
        : "Upgraded to Pro successfully."
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not upgrade subscription.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
