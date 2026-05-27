import { AppShell } from "@/components/app-shell";
import { requireUser } from "@/lib/data";
import { ProfileEditor } from "@/app/profile/profile-editor";

export default async function ProfilePage() {
  const { user, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Profile"
      subtitle="Edit the person information used by this EasyNote account."
    >
      <ProfileEditor
        email={user.email ?? ""}
        initialFirstName={profile?.first_name ?? ""}
        initialLastName={profile?.last_name ?? ""}
        initialPhone={profile?.phone_number ?? ""}
        initialAvatar={profile?.avatar_data_url ?? ""}
      />
    </AppShell>
  );
}

