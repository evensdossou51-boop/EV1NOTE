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
    const billing = await getBillingSnapshot(supabase, user.id);
    if (!billing.stripeCustomerId) {
      return NextResponse.json(
        {
          error:
            "No Stripe customer profile found yet. Start a subscription first, then edit payment method."
        },
        { status: 400 }
      );
    }

    const stripe = getStripeClient();
    const origin = resolveOrigin(request);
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
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not open payment method settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

