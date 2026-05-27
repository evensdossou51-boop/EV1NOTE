import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import { checkCalendarConflict } from "@/lib/google-calendar";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

const bodySchema = z.object({
  calendarId: z.string().min(1),
  startDateTime: z.string().datetime(),
  endDateTime: z.string().datetime(),
  timeZone: z.string().default(DEFAULT_TIMEZONE)
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_events_conflict", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = bodySchema.parse(await request.json());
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

    const result = await checkCalendarConflict(token, {
      calendarId: payload.calendarId,
      startTime: payload.startDateTime,
      endTime: payload.endDateTime,
      timeZone: payload.timeZone
    });

    return NextResponse.json(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not check conflict.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
