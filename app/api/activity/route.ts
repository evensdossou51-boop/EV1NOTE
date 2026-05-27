import { NextRequest, NextResponse } from "next/server";
import { getUserOrError } from "@/lib/auth";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { ensureWorkspaceContext } from "@/lib/workspace";

type ActivityType =
  | "note_created"
  | "event_created"
  | "task_created"
  | "notification_status";

interface ActivityRow {
  id: string;
  type: ActivityType;
  title: string;
  subtitle: string;
  timestamp: string;
}

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "activity_get", maxRequests: 120, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;
  const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
  const workspaceId = workspaceContext.activeWorkspaceId;

  const [notesRes, eventsRes, recipientsRes] = await Promise.all([
    supabase
      .from("notes")
      .select("id,title,created_at")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("calendar_items")
      .select("id,title,start_time,created_at")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("item_recipients")
      .select("id,source_type,display_name,channel,delivery_status,delivery_status_updated_at,created_at")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(40)
  ]);

  let tasksRes = await supabase
    .from("task_items")
    .select("id,title,due_at,created_at")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceId)
    .order("created_at", { ascending: false })
    .limit(40);

  if (isMissingColumnError(tasksRes.error, "task_items", "workspace_id")) {
    tasksRes = await supabase
      .from("task_items")
      .select("id,title,due_at,created_at")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(40);
  }

  const items: ActivityRow[] = [
    ...((notesRes.data ?? []).map((row) => ({
      id: `note-${row.id}`,
      type: "note_created" as const,
      title: `Note created: ${row.title}`,
      subtitle: "Quick note saved",
      timestamp: row.created_at
    })) as ActivityRow[]),
    ...((eventsRes.data ?? []).map((row) => ({
      id: `event-${row.id}`,
      type: "event_created" as const,
      title: `Event created: ${row.title}`,
      subtitle: row.start_time ? `Starts ${new Date(row.start_time).toLocaleString("en-US")}` : "Scheduled",
      timestamp: row.created_at
    })) as ActivityRow[]),
    ...((tasksRes.data ?? []).map((row) => ({
      id: `task-${row.id}`,
      type: "task_created" as const,
      title: `Task created: ${row.title}`,
      subtitle: row.due_at ? `Due ${new Date(row.due_at).toLocaleString("en-US")}` : "No due time",
      timestamp: row.created_at
    })) as ActivityRow[]),
    ...((recipientsRes.data ?? []).map((row) => ({
      id: `recipient-${row.id}`,
      type: "notification_status" as const,
      title: `Notification ${row.delivery_status}: ${row.display_name ?? "recipient"}`,
      subtitle: `${row.channel.toUpperCase()} • ${row.source_type}`,
      timestamp: row.delivery_status_updated_at ?? row.created_at
    })) as ActivityRow[])
  ]
    .sort((a, b) => +new Date(b.timestamp) - +new Date(a.timestamp))
    .slice(0, 150);

  return NextResponse.json({ items });
}
