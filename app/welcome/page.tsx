import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { WelcomeClient } from "@/app/welcome/welcome-client";
import { syncSubscriptionFromCheckoutSession } from "@/lib/billing-sync";

function buildWelcomeNextPath({
  fromSubscription,
  forceShowWelcome,
  checkoutSessionId
}: {
  fromSubscription: boolean;
  forceShowWelcome: boolean;
  checkoutSessionId: string;
}) {
  if (!fromSubscription) return "/welcome";

  const params = new URLSearchParams({ subscription: "started" });
  if (forceShowWelcome) {
    params.set("first_checkout", "1");
  }
  if (checkoutSessionId.startsWith("cs_")) {
    params.set("session_id", checkoutSessionId);
  }

  return `/welcome?${params.toString()}`;
}

export default async function WelcomePage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const rawSubscription = Array.isArray(params.subscription)
    ? params.subscription[0]
    : params.subscription;
  const rawSessionId = Array.isArray(params.session_id)
    ? params.session_id[0]
    : params.session_id;
  const rawFirstCheckout = Array.isArray(params.first_checkout)
    ? params.first_checkout[0]
    : params.first_checkout;
  const checkoutSessionId =
    typeof rawSessionId === "string" ? rawSessionId.trim() : "";
  const forceShowWelcome = rawFirstCheckout === "1";
  const fromSubscription = rawSubscription === "started";

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    const nextPath = buildWelcomeNextPath({
      fromSubscription,
      forceShowWelcome,
      checkoutSessionId
    });
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  if (fromSubscription && checkoutSessionId) {
    try {
      await syncSubscriptionFromCheckoutSession(checkoutSessionId, user.id);
    } catch {
      // Webhook can still sync in background; don't block welcome page.
    }
  }

  const nextPath = "/dashboard";

  return (
    <WelcomeClient
      nextPath={nextPath}
      fastTrack={fromSubscription}
      forceShow={forceShowWelcome}
    />
  );
}
