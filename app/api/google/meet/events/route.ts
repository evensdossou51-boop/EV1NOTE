import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REMINDER_MINUTES, DEFAULT_TIMEZONE } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import {
  createGoogleCalendarEvent,
  getGoogleEventsInRange,
  listAllGoogleCalendars
} from "@/lib/google-calendar";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

const querySchema = z.object({
  calendarId: z.string().optional(),
  timeZone: z.string().optional(),
  days: z.coerce.number().int().min(1).max(30).optional(),
  meetOnly: z
    .string()
    .optional()
    .transform((value) => value !== "false")
});

const postSchema = z.object({
  calendarId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  location: z.string().optional().nullable(),
  startDateTime: z.string().datetime(),
  endDateTime: z.string().datetime(),
  timeZone: z.string().default(DEFAULT_TIMEZONE),
  attendees: z.array(z.string().email()).default([]),
  reminderMinutes: z.number().int().min(0).max(40320).optional()
});

function meetLinkForEvent(event: {
  hangoutLink: string | null;
  conferenceData: { entryPoints?: Array<{ entryPointType?: string; uri?: string }> } | null;
}) {
  if (event.hangoutLink) return event.hangoutLink;
  const videoLink = event.conferenceData?.entryPoints?.find(
    (entry) => entry.entryPointType === "video" && entry.uri
  )?.uri;
  return videoLink ?? null;
}

function isWritableRole(role?: string) {
  return role === "owner" || role === "writer";
}

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_meet_events_get", maxRequests: 60, windowSeconds: 60 }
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

    const now = new Date();
    const days = params.days ?? 14;
    const end = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);

    const events = await getGoogleEventsInRange(token, {
      calendarId: params.calendarId ?? "all",
      startTime: now.toISOString(),
      endTime: end.toISOString(),
      timeZone: params.timeZone ?? DEFAULT_TIMEZONE
    });

    const mapped = events
      .map((event) => {
        const meetLink = meetLinkForEvent(event);
        return {
          id: event.id,
          title: event.title,
          start: event.start,
          end: event.end,
          location: event.location,
          htmlLink: event.htmlLink,
          hangoutLink: meetLink,
          calendarId: event.calendarId,
          calendarName: event.calendarName,
          attendees: (event.attendees ?? []).map((attendee) => attendee.email).filter(Boolean)
        };
      })
      .filter((event) => (params.meetOnly ? Boolean(event.hangoutLink) : true));

    return NextResponse.json({ events: mapped });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Meet events.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_meet_events_post", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = postSchema.parse(await request.json());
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
          calendars.find((calendar) => isWritableRole(calendar.accessRole))?.id ??
          "primary"
        : selected.id;

    const writable = calendars.find((calendar) => calendar.id === calendarIdForCreate);
    if (writable && !isWritableRole(writable.accessRole)) {
      return NextResponse.json(
        { error: `Calendar "${writable.summary}" is read-only.` },
        { status: 400 }
      );
    }

    const event = await createGoogleCalendarEvent(token, {
      calendarId: calendarIdForCreate,
      title: payload.title,
      description: payload.description,
      location: payload.location ?? null,
      startTime: payload.startDateTime,
      endTime: payload.endDateTime,
      reminderMinutes: payload.reminderMinutes ?? DEFAULT_REMINDER_MINUTES,
      attendees: payload.attendees,
      addGoogleMeet: true
    });

    return NextResponse.json({
      eventId: event.id,
      htmlLink: event.htmlLink ?? null,
      calendarId: calendarIdForCreate
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create Meet event.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
