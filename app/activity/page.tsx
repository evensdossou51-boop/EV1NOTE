import { AppShell } from "@/components/app-shell";
import { ActivityClient } from "@/app/activity/activity-client";
import { requireUser } from "@/lib/data";

export default async function ActivityPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Activity"
      subtitle="Unified timeline of notes, tasks, events, and notification delivery."
    >
      <ActivityClient />
    </AppShell>
  );
}
