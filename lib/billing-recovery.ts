import { createAdminClient } from "@/lib/supabase/admin";

export async function recoverBillingUserLink(userId: string, userEmail: string | null) {
  if (!userEmail) return false;
  const email = userEmail.trim().toLowerCase();
  if (!email) return false;

  const supabaseAdmin = createAdminClient();
  const { data: candidate } = await supabaseAdmin
    .from("billing_subscriptions")
    .select("stripe_subscription_id,user_id,customer_email,updated_at,created_at")
    .ilike("customer_email", email)
    .order("updated_at", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!candidate?.stripe_subscription_id) return false;
  if (candidate.user_id === userId) return false;

  const { error } = await supabaseAdmin
    .from("billing_subscriptions")
    .update({ user_id: userId, updated_at: new Date().toISOString() })
    .eq("stripe_subscription_id", candidate.stripe_subscription_id);

  return !error;
}

