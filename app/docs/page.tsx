import { AppShell } from "@/components/app-shell";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import { DocsClient } from "@/app/docs/docs-client";

export default async function DocsPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Docs"
      subtitle="Generate structured meeting notes and reports."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="docs"
          featureSummary="Generate polished documents, briefs, and meeting notes."
        />
        <DocsClient />
      </div>
    </AppShell>
  );
}
