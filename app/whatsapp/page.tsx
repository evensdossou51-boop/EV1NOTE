import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { formatDateTime } from "@/lib/date";
import { requireUser } from "@/lib/data";
import type { CalendarItemRow } from "@/lib/types";

export default async function WhatsAppPage() {
  const { user, supabase, profile } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  const { data } = await supabase
    .from("calendar_items")
    .select("*")
    .eq("user_id", user.id)
    .eq("reminder_channel", "whatsapp")
    .order("created_at", { ascending: false })
    .limit(100);

  const rows = (data ?? []) as CalendarItemRow[];

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="WhatsApp"
      subtitle="WhatsApp reminder and notification timeline."
    >
      {rows.length === 0 ? (
        <EmptyState
          title="No WhatsApp reminders yet"
          description="Set default channel to WhatsApp in Settings and create an event reminder."
        />
      ) : (
        <section className="space-y-3">
          {rows.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-white p-4 shadow-card">
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs text-slate-500">
                Start: {formatDateTime(item.start_time)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Status: {item.reminder_status}
              </p>
              {item.reminder_target ? (
                <p className="mt-1 text-xs text-slate-500">Target: {item.reminder_target}</p>
              ) : null}
            </article>
          ))}
        </section>
      )}
    </AppShell>
  );
}
