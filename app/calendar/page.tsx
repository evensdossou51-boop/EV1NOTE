import { AppShell } from "@/components/app-shell";
import { CalendarClient } from "@/app/calendar/calendar-client";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { CalendarCalendarsPanel } from "@/app/calendar/calendar-calendars-panel";
import { requireUser } from "@/lib/data";
import { isMissingColumnError } from "@/lib/supabase-errors";
import type { CalendarItemRow } from "@/lib/types";

export default async function CalendarPage() {
  const { user, supabase, profile, workspaceContext } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  let calendarQuery = await supabase
    .from("calendar_items")
    .select("*")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .order("start_time", { ascending: true })
    .limit(100);

  if (isMissingColumnError(calendarQuery.error, "calendar_items", "workspace_id")) {
    calendarQuery = await supabase
      .from("calendar_items")
      .select("*")
      .eq("user_id", user.id)
      .order("start_time", { ascending: true })
      .limit(100);
  }

  const { data } = calendarQuery;

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Calendar"
      subtitle="Events synced from EasyNote to Google Calendar."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="calendar"
          featureSummary="Sync events, availability, conflicts, and reminders with Google Calendar."
        />
        <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_320px]">
          <CalendarClient initialItems={(data ?? []) as CalendarItemRow[]} />
          <div>
            <CalendarCalendarsPanel />
          </div>
        </div>
      </div>
    </AppShell>
  );
}
