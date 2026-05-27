import { AppShell } from "@/components/app-shell";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import type { UserContactRow } from "@/lib/types";
import { ContactsClient } from "@/app/contacts/contacts-client";

export default async function ContactsPage() {
  const { user, profile, supabase, workspaceContext } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;
  const { data: contactsData } = await supabase
    .from("user_contacts")
    .select(
      "id,user_id,workspace_id,display_name,whatsapp_number,aliases,created_at,updated_at"
    )
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .order("display_name", { ascending: true });
  const initialContacts = (contactsData ?? []) as UserContactRow[];

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Contacts"
      subtitle="Find people quickly and reuse attendee details."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="contacts"
          featureSummary="Find people fast, reuse attendees, and enrich meeting workflows."
        />
        <ContactsClient initialContacts={initialContacts} />
      </div>
    </AppShell>
  );
}
