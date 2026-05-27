import { DashboardClient } from "@/app/dashboard/dashboard-client";
import { getDashboardData, requireUser } from "@/lib/data";

export default async function DashboardPage() {
  const { user, profile, googleConnected, billing, workspaceContext } = await requireUser();
  const { notes, recentEvents } = await getDashboardData(
    user,
    workspaceContext.activeWorkspaceId
  );
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <DashboardClient
      initialNotes={notes}
      initialEvents={recentEvents}
      googleConnected={googleConnected}
      planTier={billing.planTier}
      showTutorial={!profile?.dashboard_tutorial_completed_at}
      firstName={profile?.first_name ?? "there"}
      displayName={displayName ?? user.email ?? "there"}
      email={user.email ?? null}
      avatarDataUrl={profile?.avatar_data_url ?? null}
    />
  );
}
