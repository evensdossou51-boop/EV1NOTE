import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REMINDER_MINUTES, DEFAULT_TIMEZONE } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import { createGoogleCalendarEvent, listAllGoogleCalendars } from "@/lib/google-calendar";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

const bodySchema = z.object({
  calendarId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  startDateTime: z.string().datetime(),
  endDateTime: z.string().datetime(),
  timeZone: z.string().default(DEFAULT_TIMEZONE),
  attendees: z.array(z.string().email()).default([]),
  reminderMinutes: z.number().int().min(0).max(40320).optional(),
  addGoogleMeet: z.boolean().optional(),
  recurrenceRule: z.string().optional().nullable()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_events_create", maxRequests: 30, windowSeconds: 60 }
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

    const calendars = await listAllGoogleCalendars(token);
    const selected = calendars.find((calendar) => calendar.id === payload.calendarId);
    const calendarIdForCreate =
      payload.calendarId === "all" || !selected
        ? calendars.find((calendar) => calendar.primary)?.id ??
          calendars.find((calendar) => calendar.accessRole === "owner" || calendar.accessRole === "writer")
            ?.id ??
          "primary"
        : selected.id;

    const writable = calendars.find((calendar) => calendar.id === calendarIdForCreate);
    if (writable && writable.accessRole !== "owner" && writable.accessRole !== "writer") {
      return NextResponse.json(
        { error: `Calendar "${writable.summary}" is read-only.` },
        { status: 400 }
      );
    }

    const event = await createGoogleCalendarEvent(token, {
      calendarId: calendarIdForCreate,
      title: payload.title,
      description: payload.description,
      location: null,
      startTime: payload.startDateTime,
      endTime: payload.endDateTime,
      reminderMinutes: payload.reminderMinutes ?? DEFAULT_REMINDER_MINUTES,
      attendees: payload.attendees,
      addGoogleMeet: payload.addGoogleMeet,
      recurrenceRule: payload.recurrenceRule ?? null
    });

    return NextResponse.json({
      eventId: event.id,
      htmlLink: event.htmlLink ?? null,
      calendarId: calendarIdForCreate
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create Google event.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
