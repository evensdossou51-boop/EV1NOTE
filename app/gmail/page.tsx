import { AppShell } from "@/components/app-shell";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import { GmailClient } from "@/app/gmail/gmail-client";

export default async function GmailPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Gmail"
      subtitle="Convert important emails into tasks and reminders."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="gmail"
          featureSummary="Turn important emails into tasks, reminders, and AI summaries."
        />
        <GmailClient />
      </div>
    </AppShell>
  );
}
