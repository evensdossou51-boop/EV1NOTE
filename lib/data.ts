import { redirect } from "next/navigation";
import type { User } from "@supabase/supabase-js";
import { isSameNYDate } from "@/lib/date";
import { getBillingSnapshot } from "@/lib/billing";
import type { CalendarItemRow, NoteRow } from "@/lib/types";
import { createClient } from "@/lib/supabase/server";
import { ensureWorkspaceContext } from "@/lib/workspace";

interface RequireUserOptions {
  enforceOnboarding?: boolean;
}

function isProfileComplete(profile: {
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  onboarding_completed_at: string | null;
} | null) {
  if (!profile) return false;
  return Boolean(
    profile.onboarding_completed_at &&
      profile.first_name?.trim() &&
      profile.last_name?.trim() &&
      profile.phone_number?.trim()
  );
}

export async function requireUser(options: RequireUserOptions = {}) {
  const { enforceOnboarding = false } = options;
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: profile } = await supabase
    .from("user_profiles")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const onboardingComplete = isProfileComplete(profile);
  if (enforceOnboarding && !onboardingComplete) {
    redirect("/profile");
  }
  const [billing, workspaceContext] = await Promise.all([
    getBillingSnapshot(supabase, user.id),
    ensureWorkspaceContext(supabase, user.id, profile?.active_workspace_id ?? null)
  ]);

  return {
    supabase,
    user,
    profile,
    billing,
    workspaceContext,
    onboardingComplete,
    googleConnected: Boolean(profile?.google_connected_at)
  };
}

export async function getDashboardData(user: User, workspaceId: string | null) {
  const supabase = await createClient();

  const [{ data: notes }, { data: events }] = await Promise.all([
    supabase
      .from("notes")
      .select("*")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(10),
    supabase
      .from("calendar_items")
      .select("*")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("start_time", { ascending: true })
      .limit(40)
  ]);

  const typedNotes = (notes ?? []) as NoteRow[];
  const typedEvents = (events ?? []) as CalendarItemRow[];

  return {
    notes: typedNotes,
    todayEvents: typedEvents.filter((item) => isSameNYDate(item.start_time)),
    recentEvents: typedEvents
  };
}
