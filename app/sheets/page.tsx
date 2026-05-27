import { AppShell } from "@/components/app-shell";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import { SheetsClient } from "@/app/sheets/sheets-client";

export default async function SheetsPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Sheets"
      subtitle="Track operational data and automate spreadsheet updates."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="sheets"
          featureSummary="Track operations and automate spreadsheet updates."
        />
        <SheetsClient />
      </div>
    </AppShell>
  );
}
