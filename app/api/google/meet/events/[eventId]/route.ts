import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REMINDER_MINUTES, DEFAULT_TIMEZONE } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import {
  deleteGoogleCalendarEvent,
  listAllGoogleCalendars,
  updateGoogleCalendarEvent
} from "@/lib/google-calendar";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

const patchSchema = z.object({
  calendarId: z.string().min(1),
  title: z.string().min(1),
  description: z.string().default(""),
  location: z.string().optional().nullable(),
  startDateTime: z.string().datetime(),
  endDateTime: z.string().datetime(),
  timeZone: z.string().default(DEFAULT_TIMEZONE),
  attendees: z.array(z.string().email()).default([]),
  reminderMinutes: z.number().int().min(0).max(40320).optional(),
  addGoogleMeet: z.boolean().optional()
});

const deleteSchema = z.object({
  calendarId: z.string().min(1).optional()
});

function isWritableRole(role?: string) {
  return role === "owner" || role === "writer";
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_meet_events_patch", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const { eventId } = await context.params;
    if (!eventId) {
      return NextResponse.json({ error: "Event id is required." }, { status: 400 });
    }
    const payload = patchSchema.parse(await request.json());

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
    const calendarIdForUpdate =
      payload.calendarId === "all" || !selected
        ? calendars.find((calendar) => calendar.primary)?.id ??
          calendars.find((calendar) => isWritableRole(calendar.accessRole))?.id ??
          "primary"
        : selected.id;

    const writable = calendars.find((calendar) => calendar.id === calendarIdForUpdate);
    if (writable && !isWritableRole(writable.accessRole)) {
      return NextResponse.json(
        { error: `Calendar "${writable.summary}" is read-only.` },
        { status: 400 }
      );
    }

    const updated = await updateGoogleCalendarEvent(token, {
      eventId,
      calendarId: calendarIdForUpdate,
      title: payload.title,
      description: payload.description,
      location: payload.location ?? null,
      startTime: payload.startDateTime,
      endTime: payload.endDateTime,
      reminderMinutes: payload.reminderMinutes ?? DEFAULT_REMINDER_MINUTES,
      attendees: payload.attendees,
      addGoogleMeet: payload.addGoogleMeet ?? true
    });

    return NextResponse.json({
      eventId: updated.id,
      htmlLink: updated.htmlLink ?? null,
      calendarId: calendarIdForUpdate
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update Meet event.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ eventId: string }> }
) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_meet_events_delete", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const { eventId } = await context.params;
    if (!eventId) {
      return NextResponse.json({ error: "Event id is required." }, { status: 400 });
    }

    const bodyRaw = await request.json().catch(() => ({}));
    const body = deleteSchema.parse(bodyRaw);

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

    await deleteGoogleCalendarEvent(token, eventId, body.calendarId ?? "primary");
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not cancel Meet event.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
