import { AppShell } from "@/components/app-shell";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import { MeetClient } from "@/app/meet/meet-client";

export default async function MeetPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Meet"
      subtitle="Track Google Meet-ready events and launch links quickly."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="meet"
          featureSummary="Create, update, and cancel Google Meet events with conflict checks and join links."
        />
        <MeetClient />
      </div>
    </AppShell>
  );
}
