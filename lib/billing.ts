import type { SupabaseClient } from "@supabase/supabase-js";

export type PlanTier = "starter" | "pro";

type BillingPhase = "trial" | "intro" | "standard" | "canceled" | null;

interface BillingRow {
  plan_tier: PlanTier | null;
  phase: BillingPhase;
  status: string | null;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  current_period_end: string | null;
  updated_at?: string | null;
  created_at?: string | null;
}

export interface BillingSnapshot {
  planTier: PlanTier;
  status: string | null;
  phase: BillingPhase;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  currentPeriodEnd: string | null;
  hasSubscription: boolean;
}

function inferPlanTier(row: BillingRow | null): PlanTier {
  if (!row) return "starter";
  if (row.plan_tier === "pro" || row.phase === "standard") return "pro";
  return "starter";
}

function statusScore(status: string | null): number {
  switch ((status ?? "").toLowerCase()) {
    case "active":
      return 50;
    case "trialing":
      return 45;
    case "past_due":
      return 35;
    case "incomplete":
      return 25;
    case "paused":
      return 20;
    case "canceled":
    case "unpaid":
    case "incomplete_expired":
      return -30;
    default:
      return 0;
  }
}

function rowScore(row: BillingRow): number {
  const planScore = inferPlanTier(row) === "pro" ? 70 : 30;
  const hasSub = row.stripe_subscription_id ? 10 : 0;
  return planScore + statusScore(row.status) + hasSub;
}

export function isProPlan(planTier: PlanTier): boolean {
  return planTier === "pro";
}

export async function getBillingSnapshot(
  supabase: SupabaseClient,
  userId: string
): Promise<BillingSnapshot> {
  const { data } = await supabase
    .from("billing_subscriptions")
    .select(
      "plan_tier,phase,status,stripe_customer_id,stripe_subscription_id,current_period_end,updated_at,created_at"
    )
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(20);

  const rows = (data ?? []) as BillingRow[];
  const row =
    rows.length === 0
      ? null
      : rows
          .slice()
          .sort((a, b) => {
            const scoreDelta = rowScore(b) - rowScore(a);
            if (scoreDelta !== 0) return scoreDelta;
            return +new Date(b.updated_at ?? b.created_at ?? 0) -
              +new Date(a.updated_at ?? a.created_at ?? 0);
          })[0];

  return {
    planTier: inferPlanTier(row),
    status: row?.status ?? null,
    phase: row?.phase ?? null,
    stripeCustomerId: row?.stripe_customer_id ?? null,
    stripeSubscriptionId: row?.stripe_subscription_id ?? null,
    currentPeriodEnd: row?.current_period_end ?? null,
    hasSubscription: Boolean(row?.stripe_subscription_id)
  };
}
