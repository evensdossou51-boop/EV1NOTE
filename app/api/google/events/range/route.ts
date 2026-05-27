import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleEventsInRange } from "@/lib/google-calendar";

const querySchema = z.object({
  calendarId: z.string().optional(),
  calendarIds: z.string().optional(),
  startDateTime: z.string().datetime(),
  endDateTime: z.string().datetime(),
  timeZone: z.string().optional()
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_events_range", maxRequests: 80, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const params = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams.entries())
    );
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        { error: "Google Calendar is not connected yet. Connect it in Settings first." },
        { status: 400 }
      );
    }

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

    const parsedCalendarIds =
      params.calendarIds
        ?.split(",")
        .map((value) => value.trim())
        .filter(Boolean) ?? [];

    const events = await getGoogleEventsInRange(token, {
      calendarId: params.calendarId,
      calendarIds: parsedCalendarIds.length > 0 ? parsedCalendarIds : null,
      startTime: params.startDateTime,
      endTime: params.endDateTime,
      timeZone: params.timeZone ?? DEFAULT_TIMEZONE
    });

    return NextResponse.json({ events });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load calendar events.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
