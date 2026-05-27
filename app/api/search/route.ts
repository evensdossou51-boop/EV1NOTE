import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { ensureWorkspaceContext } from "@/lib/workspace";

const paramsSchema = z.object({
  q: z.string().trim().min(1).max(120)
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "search_get", maxRequests: 120, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const raw = request.nextUrl.searchParams.get("q") ?? "";
    const { q } = paramsSchema.parse({ q: raw });
    const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
    const workspaceId = workspaceContext.activeWorkspaceId;
    const like = `%${q.replace(/%/g, "\\%").replace(/_/g, "\\_")}%`;

    const [notesRes, eventsRes, recipientsRes] = await Promise.all([
      supabase
        .from("notes")
        .select("id,title,content,created_at")
        .eq("user_id", user.id)
        .eq("workspace_id", workspaceId)
        .or(`title.ilike.${like},content.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("calendar_items")
        .select("id,title,description,start_time,created_at")
        .eq("user_id", user.id)
        .eq("workspace_id", workspaceId)
        .or(`title.ilike.${like},description.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(25),
      supabase
        .from("item_recipients")
        .select("id,display_name,phone_number,message_text,channel,delivery_status,created_at")
        .eq("user_id", user.id)
        .eq("workspace_id", workspaceId)
        .eq("channel", "whatsapp")
        .or(`display_name.ilike.${like},message_text.ilike.${like},phone_number.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(25)
    ]);

    let tasksRes = await supabase
      .from("task_items")
      .select("id,title,notes,due_at,created_at")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .or(`title.ilike.${like},notes.ilike.${like}`)
      .order("created_at", { ascending: false })
      .limit(25);

    if (isMissingColumnError(tasksRes.error, "task_items", "workspace_id")) {
      tasksRes = await supabase
        .from("task_items")
        .select("id,title,notes,due_at,created_at")
        .eq("user_id", user.id)
        .or(`title.ilike.${like},notes.ilike.${like}`)
        .order("created_at", { ascending: false })
        .limit(25);
    }

    return NextResponse.json({
      notes: notesRes.data ?? [],
      events: eventsRes.data ?? [],
      tasks: tasksRes.data ?? [],
      notifications: recipientsRes.data ?? []
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not run search.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
