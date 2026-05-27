import { redirect } from "next/navigation";
import { getStripeClient } from "@/lib/stripe";

type PlanTier = "starter" | "pro";

function resolvePlan(raw: string | string[] | undefined): PlanTier {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "pro" ? "pro" : "starter";
}

function checkoutRetryPath(plan: PlanTier, reason: string) {
  const params = new URLSearchParams({
    plan,
    checkout: reason
  });

  return `/signup?${params.toString()}`;
}

function welcomePath(sessionId: string, firstCheckout: boolean) {
  const params = new URLSearchParams({
    subscription: "started",
    session_id: sessionId
  });

  if (firstCheckout) {
    params.set("first_checkout", "1");
  }

  return `/welcome?${params.toString()}`;
}

export default async function CheckoutReturnPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const plan = resolvePlan(params.plan);
  const rawStatus = Array.isArray(params.status) ? params.status[0] : params.status;
  const rawSessionId = Array.isArray(params.session_id)
    ? params.session_id[0]
    : params.session_id;
  const rawFirstCheckout = Array.isArray(params.first_checkout)
    ? params.first_checkout[0]
    : params.first_checkout;
  const sessionId = typeof rawSessionId === "string" ? rawSessionId.trim() : "";
  const firstCheckout = rawFirstCheckout === "1";

  if (rawStatus === "canceled") {
    redirect(checkoutRetryPath(plan, "canceled"));
  }

  if (!sessionId.startsWith("cs_")) {
    redirect(checkoutRetryPath(plan, "failed"));
  }

  const paidCheckout = await (async () => {
    try {
      const stripe = getStripeClient();
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      return (
        session.status === "complete" &&
        (session.payment_status === "paid" ||
          session.payment_status === "no_payment_required")
      );
    } catch {
      return false;
    }
  })();

  if (paidCheckout) {
    redirect(welcomePath(sessionId, firstCheckout));
  }

  redirect(checkoutRetryPath(plan, "failed"));
}
