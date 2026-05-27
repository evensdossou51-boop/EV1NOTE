import { NextRequest, NextResponse } from "next/server";
import { assertRequiredEnv, env } from "@/lib/env";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot } from "@/lib/billing";
import { getStripeClient } from "@/lib/stripe";
import { recordDisclaimerAcceptance } from "@/lib/legal-consent";

export const runtime = "nodejs";

function resolveCurrentPeriodEndEpoch(subscription: any): number | null {
  const topLevel =
    typeof subscription.current_period_end === "number"
      ? subscription.current_period_end
      : null;
  const itemLevel =
    typeof subscription.items?.data?.[0]?.current_period_end === "number"
      ? subscription.items.data[0].current_period_end
      : null;
  return topLevel ?? itemLevel;
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "billing_downgrade", maxRequests: 12, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    assertRequiredEnv(["stripeSecretKey", "stripeStarterPriceId"]);

    const body = (await request.json().catch(() => ({}))) as {
      acceptDowngradeTerms?: boolean;
    };

    if (!body.acceptDowngradeTerms) {
      return NextResponse.json(
        {
          error:
            "Please accept the downgrade terms. Downgrade applies on your next billing period."
        },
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
      disclaimerKey: "billing_downgrade",
      disclaimerVersion: "v1",
      disclaimerText:
        "I understand this downgrade takes effect on my next billing period and Starter pricing applies on renewal.",
      context: {
        acceptedDowngradeTerms: true
      },
      ipAddress,
      userAgent
    });

    const billing = await getBillingSnapshot(supabase, user.id);
    if (!billing.stripeSubscriptionId) {
      return NextResponse.json(
        { error: "No active subscription found to downgrade." },
        { status: 400 }
      );
    }

    const stripe = getStripeClient();
    const subscription = await stripe.subscriptions.retrieve(
      billing.stripeSubscriptionId,
      {
        expand: ["items.data.price", "schedule"]
      }
    );

    const currentItem = subscription.items.data[0];
    if (!currentItem) {
      return NextResponse.json(
        { error: "No active subscription item found." },
        { status: 400 }
      );
    }

    const currentPriceId =
      typeof currentItem.price === "string"
        ? currentItem.price
        : (currentItem.price?.id ?? "");

    if (currentPriceId === env.stripeStarterPriceId) {
      return NextResponse.json({
        scheduled: false,
        alreadyStarter: true,
        message: "Your subscription is already on Starter."
      });
    }

    const periodEndEpoch = resolveCurrentPeriodEndEpoch(subscription);
    if (!periodEndEpoch) {
      return NextResponse.json(
        { error: "Could not determine current billing period end." },
        { status: 400 }
      );
    }

    const quantity = currentItem.quantity ?? 1;
    let scheduleId: string;
    let scheduleStart: number;

    const attachedScheduleId =
      typeof subscription.schedule === "string"
        ? subscription.schedule
        : subscription.schedule?.id ?? null;

    if (attachedScheduleId) {
      const existing = await stripe.subscriptionSchedules.retrieve(attachedScheduleId);

      const hasStarterNextPhase = (existing.phases ?? []).some((phase: any) => {
        const phaseStart = typeof phase.start_date === "number" ? phase.start_date : 0;
        const priceId =
          typeof phase.items?.[0]?.price === "string"
            ? phase.items[0].price
            : phase.items?.[0]?.price?.id ?? "";
        return phaseStart >= periodEndEpoch && priceId === env.stripeStarterPriceId;
      });

      if (hasStarterNextPhase) {
        return NextResponse.json({
          scheduled: true,
          alreadyScheduled: true,
          effectiveAt: new Date(periodEndEpoch * 1000).toISOString(),
          message: "Downgrade is already scheduled for your next billing period."
        });
      }

      scheduleId = existing.id;
      scheduleStart =
        typeof existing.current_phase?.start_date === "number"
          ? existing.current_phase.start_date
          : Math.floor(Date.now() / 1000);
    } else {
      const created = await stripe.subscriptionSchedules.create({
        from_subscription: subscription.id
      });
      scheduleId = created.id;
      scheduleStart =
        typeof created.current_phase?.start_date === "number"
          ? created.current_phase.start_date
          : Math.floor(Date.now() / 1000);
    }

    await stripe.subscriptionSchedules.update(scheduleId, {
      end_behavior: "release",
      proration_behavior: "none",
      phases: [
        {
          start_date: scheduleStart,
          end_date: periodEndEpoch,
          items: [{ price: currentPriceId, quantity }]
        },
        {
          start_date: periodEndEpoch,
          items: [{ price: env.stripeStarterPriceId, quantity }],
          proration_behavior: "none"
        }
      ]
    });

    return NextResponse.json({
      scheduled: true,
      effectiveAt: new Date(periodEndEpoch * 1000).toISOString(),
      message:
        "Downgrade scheduled. Your plan will switch to Starter on your next billing period."
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not schedule downgrade.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
