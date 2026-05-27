import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot } from "@/lib/billing";
import { getStripeClient } from "@/lib/stripe";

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
  const auth = await getUserOrError(request);
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    assertRequiredEnv(["stripeSecretKey"]);

    const stripe = getStripeClient();
    const origin = resolveOrigin(request);
    const billing = await getBillingSnapshot(supabase, user.id);

    if (billing.stripeCustomerId) {
      const portal = await stripe.billingPortal.sessions.create({
        customer: billing.stripeCustomerId,
        return_url: `${origin}/settings`
      });

      if (!portal.url) {
        return NextResponse.json(
          { error: "Stripe billing portal URL is missing." },
          { status: 500 }
        );
      }

      return NextResponse.json({ url: portal.url });
    }

    assertRequiredEnv(["stripeProPriceId"]);
    const trialDays = Number(env.stripeTrialDays || "0");
    const safeTrialDays =
      Number.isFinite(trialDays) && trialDays >= 0 ? Math.floor(trialDays) : 0;

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: env.stripeProPriceId, quantity: 1 }],
      success_url: `${origin}/welcome?subscription=started&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/settings`,
      customer_email: user.email ?? undefined,
      subscription_data: {
        ...(safeTrialDays > 0 ? { trial_period_days: safeTrialDays } : {}),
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

    return NextResponse.json({ url: session.url });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not open billing portal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
