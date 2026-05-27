import { AppShell } from "@/components/app-shell";
import { SettingsClient } from "@/app/settings/settings-client";
import { requireUser } from "@/lib/data";
import type {
  LegalDisclaimerAcceptanceRow,
  NotificationSettingsRow
} from "@/lib/types";

export default async function SettingsPage() {
  const { user, supabase, profile, billing } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  const { data } = await supabase
    .from("user_notification_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  const { data: legalLogsData, error: legalLogsError } = await supabase
    .from("legal_disclaimer_acceptances")
    .select("*")
    .eq("user_id", user.id)
    .order("accepted_at", { ascending: false })
    .limit(20);

  const legalLogsMissingTable = legalLogsError?.code === "42P01";
  const legalLogs = (legalLogsData ?? []) as LegalDisclaimerAcceptanceRow[];

  const rawSettings = data as Partial<NotificationSettingsRow> | null;
  const initialSettings: NotificationSettingsRow = {
    user_id: rawSettings?.user_id ?? user.id,
    default_channel:
      rawSettings?.default_channel === "whatsapp" ? "whatsapp" : "google",
    whatsapp_number: rawSettings?.whatsapp_number ?? null,
    created_at: rawSettings?.created_at ?? new Date().toISOString(),
    updated_at: rawSettings?.updated_at ?? new Date().toISOString()
  };

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Settings"
      subtitle="Manage account and app behavior."
    >
      <SettingsClient
        initialSettings={initialSettings}
        legalLogs={legalLogs}
        legalLogsMissingTable={legalLogsMissingTable}
        planTier={billing.planTier}
        billingStatus={billing.status}
        billingPeriodEnd={billing.currentPeriodEnd}
        googleConnected={Boolean(profile?.google_connected_at)}
        googleAccountEmail={profile?.google_account_email ?? null}
        showTutorial={!profile?.dashboard_tutorial_completed_at}
      />
    </AppShell>
  );
}
