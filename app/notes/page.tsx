import { AppShell } from "@/components/app-shell";
import { NotesClient } from "@/app/notes/notes-client";
import { requireUser } from "@/lib/data";
import type { NoteRow } from "@/lib/types";

export default async function NotesPage() {
  const { user, supabase, profile, workspaceContext } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  const { data: notes } = await supabase
    .from("notes")
    .select("*")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .order("created_at", { ascending: false })
    .limit(50);

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Notes"
      subtitle="Quick ideas and reminders you captured in EasyNote."
    >
      <NotesClient initialNotes={(notes ?? []) as NoteRow[]} />
    </AppShell>
  );
}
