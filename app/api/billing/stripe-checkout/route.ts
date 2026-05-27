import { NextRequest, NextResponse } from "next/server";
import { env, assertRequiredEnv } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { getStripeClient } from "@/lib/stripe";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getRequestSecurityContext } from "@/lib/security-request";
import { logSecurityEvent } from "@/lib/security-audit";

export const runtime = "nodejs";

type CheckoutPlan = "starter" | "pro";

function resolvePlan(raw: unknown): CheckoutPlan {
  if (raw === "pro") return "pro";
  return "starter";
}

function resolvePriceId(plan: CheckoutPlan) {
  return plan === "pro" ? env.stripeProPriceId : env.stripeStarterPriceId;
}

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
  try {
    const requestContext = getRequestSecurityContext(request);
    const ipKey = requestContext.ipAddress ?? "unknown-ip";
    const rateLimit = await enforceRateLimit({
      identifier: `public:billing_checkout:${ipKey}`,
      maxRequests: 20,
      windowSeconds: 60
    });

    if (!rateLimit.allowed) {
      await logSecurityEvent({
        eventType: "billing_checkout_rate_limited",
        severity: "warning",
        message: "Public checkout session creation exceeded rate limit.",
        metadata: {
          resetAt: rateLimit.resetAt,
          count: rateLimit.count
        },
        ipAddress: requestContext.ipAddress,
        userAgent: requestContext.userAgent,
        path: requestContext.path,
        method: requestContext.method
      });
      return NextResponse.json(
        { error: "Too many requests. Please wait and try again." },
        { status: 429 }
      );
    }

    assertRequiredEnv(["stripeSecretKey"]);

    const body = (await request.json().catch(() => ({}))) as {
      plan?: unknown;
    };
    const plan = resolvePlan(body.plan);
    const selectedPriceId = resolvePriceId(plan);
    if (!selectedPriceId) {
      return NextResponse.json(
        {
          error:
            plan === "pro"
              ? "Missing environment variable(s): stripeProPriceId"
              : "Missing environment variable(s): stripeStarterPriceId"
        },
        { status: 500 }
      );
    }

    const stripe = getStripeClient();
    const origin = resolveOrigin(request);
    const trialDays = Number(env.stripeTrialDays || "7");
    const safeTrialDays =
      Number.isFinite(trialDays) && trialDays >= 0 ? Math.floor(trialDays) : 7;

    const supabase = await createClient();
    const {
      data: { user }
    } = await supabase.auth.getUser();

    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price: selectedPriceId, quantity: 1 }],
      success_url: `${origin}/checkout/return?status=success&plan=${plan}&first_checkout=1&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/checkout/return?status=canceled&plan=${plan}`,
      customer_email: user?.email ?? undefined,
      allow_promotion_codes: true,
      subscription_data: {
        ...(safeTrialDays > 0 ? { trial_period_days: safeTrialDays } : {}),
        metadata: {
          app: "easynote",
          plan_tier: plan,
          user_id: user?.id ?? "",
          user_email: user?.email ?? ""
        }
      },
      metadata: {
        app: "easynote",
        plan_tier: plan,
        user_id: user?.id ?? "",
        user_email: user?.email ?? ""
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
      error instanceof Error ? error.message : "Could not create Stripe checkout.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
