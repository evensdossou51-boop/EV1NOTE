import { NextRequest, NextResponse } from "next/server";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleTodayEvents } from "@/lib/google-calendar";
import { isMissingColumnError } from "@/lib/supabase-errors";
import { ensureWorkspaceContext } from "@/lib/workspace";

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "calendar_repair", maxRequests: 20, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        { error: "Google Calendar is not connected. Connect in Settings first." },
        { status: 400 }
      );
    }

    const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
    const workspaceId = workspaceContext.activeWorkspaceId;
    const {
      data: { session }
    } = await supabase.auth.getSession();
    const token = session?.provider_token ?? (await getStoredGoogleAccessToken(user.id));
    if (!token) {
      return NextResponse.json(
        { error: "Google Calendar access is missing. Open Settings and reconnect Google once." },
        { status: 400 }
      );
    }

    const googleEvents = await getGoogleTodayEvents(token, {
      calendarId: "all",
      timeZone: "America/New_York"
    });

    const { data: localRows } = await supabase
      .from("calendar_items")
      .select("id,google_calendar_event_id")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .order("created_at", { ascending: false })
      .limit(300);
    const localIds = new Set((localRows ?? []).map((row) => row.google_calendar_event_id).filter(Boolean));

    const missing = googleEvents.filter((event) => !localIds.has(event.id));
    if (missing.length > 0) {
      const recordsWithCalendar = missing.slice(0, 50).map((event) => ({
        user_id: user.id,
        workspace_id: workspaceId,
        title: event.title,
        description: `Recovered from Google Calendar (${event.calendarName})`,
        location: event.location,
        start_time: event.start ?? new Date().toISOString(),
        end_time:
          event.end ??
          new Date(Date.now() + 60 * 60 * 1000).toISOString(),
        reminder_minutes: 15,
        google_calendar_id: event.calendarId,
        google_calendar_event_id: event.id,
        status: "pending",
        reminder_channel: "google",
        reminder_status: "skipped"
      }));

      let insertRes = await supabase.from("calendar_items").insert(recordsWithCalendar);
      if (isMissingColumnError(insertRes.error, "calendar_items", "google_calendar_id")) {
        const recordsWithoutCalendar = recordsWithCalendar.map(
          ({ google_calendar_id: _skip, ...rest }) => rest
        );
        insertRes = await supabase.from("calendar_items").insert(recordsWithoutCalendar);
      }

      if (insertRes.error) {
        return NextResponse.json({ error: insertRes.error.message }, { status: 400 });
      }
    }

    return NextResponse.json({
      ok: true,
      recovered: missing.length
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not repair sync.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
