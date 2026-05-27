import { AppShell } from "@/components/app-shell";
import { SearchClient } from "@/app/search/search-client";
import { requireUser } from "@/lib/data";

export default async function SearchPage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Search"
      subtitle="Find anything across notes, tasks, and calendar events."
    >
      <SearchClient />
    </AppShell>
  );
}
