import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { findCalendarConflicts } from "@/lib/google-calendar";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

const payloadSchema = z.object({
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  calendar_id: z.string().min(1).optional().nullable()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request);
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        {
          error:
            "Google Calendar access is missing. Sign in with Google again and approve EasyNote permissions."
        },
        { status: 400 }
      );
    }

    const payload = payloadSchema.parse(await request.json());

    const {
      data: { session }
    } = await supabase.auth.getSession();
    const token = session?.provider_token ?? (await getStoredGoogleAccessToken(user.id));
    if (!token) {
      return NextResponse.json(
        {
          error:
            "Google Calendar access is missing. Open Settings and reconnect Google once, then try again."
        },
        { status: 400 }
      );
    }

    const conflicts = await findCalendarConflicts(token, {
      calendarId: payload.calendar_id,
      startTime: payload.start_time,
      endTime: payload.end_time
    });

    return NextResponse.json({
      has_conflict: conflicts.length > 0,
      conflicts
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not check conflicts.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
