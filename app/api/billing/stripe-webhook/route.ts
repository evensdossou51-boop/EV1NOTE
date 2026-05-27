import type Stripe from "stripe";
import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getStripeClient } from "@/lib/stripe";
import { syncSubscriptionRecord } from "@/lib/billing-sync";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getRequestSecurityContext } from "@/lib/security-request";
import { logSecurityEvent } from "@/lib/security-audit";

export const runtime = "nodejs";

export async function POST(request: NextRequest) {
  try {
    const requestContext = getRequestSecurityContext(request);
    const ipKey = requestContext.ipAddress ?? "unknown-ip";
    const rateLimit = await enforceRateLimit({
      identifier: `public:stripe_webhook:${ipKey}`,
      maxRequests: 240,
      windowSeconds: 60
    });

    if (!rateLimit.allowed) {
      await logSecurityEvent({
        eventType: "stripe_webhook_rate_limited",
        severity: "warning",
        message: "Stripe webhook endpoint exceeded rate limit.",
        metadata: { resetAt: rateLimit.resetAt, count: rateLimit.count },
        ipAddress: requestContext.ipAddress,
        userAgent: requestContext.userAgent,
        path: requestContext.path,
        method: requestContext.method
      });
      return NextResponse.json(
        { error: "Too many requests." },
        { status: 429 }
      );
    }

    assertRequiredEnv(["stripeSecretKey", "stripeWebhookSecret"]);
    const signature = request.headers.get("stripe-signature");
    if (!signature) {
      await logSecurityEvent({
        eventType: "stripe_signature_missing",
        severity: "warning",
        message: "Stripe webhook request missing signature.",
        metadata: {},
        ipAddress: requestContext.ipAddress,
        userAgent: requestContext.userAgent,
        path: requestContext.path,
        method: requestContext.method
      });
      return NextResponse.json(
        { error: "Missing Stripe signature." },
        { status: 400 }
      );
    }

    const payload = await request.text();
    const stripe = getStripeClient();
    const event = stripe.webhooks.constructEvent(
      payload,
      signature,
      env.stripeWebhookSecret
    );

    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object as Stripe.Checkout.Session;
        const subscriptionId =
          typeof session.subscription === "string" ? session.subscription : null;
        if (subscriptionId) {
          await syncSubscriptionRecord(subscriptionId);
        }
        break;
      }
      case "invoice.paid": {
        const invoice = event.data.object as Stripe.Invoice;
        const subscriptionCandidate = (invoice as unknown as { subscription?: unknown })
          .subscription;
        const subscriptionId =
          typeof subscriptionCandidate === "string" ? subscriptionCandidate : null;
        if (subscriptionId) {
          await syncSubscriptionRecord(subscriptionId);
        }
        break;
      }
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const subscription = event.data.object as Stripe.Subscription;
        await syncSubscriptionRecord(subscription.id);
        break;
      }
      default:
        break;
    }

    return NextResponse.json({ received: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Stripe webhook failed.";
    if ((error as Error)?.message?.toLowerCase().includes("signature")) {
      await logSecurityEvent({
        eventType: "stripe_signature_invalid",
        severity: "warning",
        message: "Stripe webhook signature validation failed.",
        metadata: {
          detail: message
        }
      });
    }
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
