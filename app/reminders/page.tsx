import { AppShell } from "@/components/app-shell";
import { RemindersClient } from "@/app/reminders/reminders-client";
import { requireUser } from "@/lib/data";
import type { CalendarItemRow, ItemRecipientRow } from "@/lib/types";

export default async function RemindersPage() {
  const { user, supabase, profile, workspaceContext } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  const { data } = await supabase
    .from("calendar_items")
    .select("*")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .in("reminder_channel", ["whatsapp"])
    .order("created_at", { ascending: false })
    .limit(150);
  const { data: recipientData } = await supabase
    .from("item_recipients")
    .select("*")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .in("channel", ["whatsapp"])
    .order("created_at", { ascending: false })
    .limit(150);

  const rows = ((data ?? []) as CalendarItemRow[]).sort((a, b) => {
    const aTime =
      a.reminder_delivery_status_updated_at ??
      a.reminder_last_attempt_at ??
      a.reminder_sent_at ??
      a.created_at;
    const bTime =
      b.reminder_delivery_status_updated_at ??
      b.reminder_last_attempt_at ??
      b.reminder_sent_at ??
      b.created_at;
    return +new Date(bTime) - +new Date(aTime);
  });
  const recipientRows = ((recipientData ?? []) as ItemRecipientRow[]).sort((a, b) => {
    const aTime = a.delivery_status_updated_at ?? a.last_attempt_at ?? a.created_at;
    const bTime = b.delivery_status_updated_at ?? b.last_attempt_at ?? b.created_at;
    return +new Date(bTime) - +new Date(aTime);
  });

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Reminder History"
      subtitle="Delivery timeline for WhatsApp reminders."
    >
      <RemindersClient calendarItems={rows} recipientItems={recipientRows} />
    </AppShell>
  );
}
