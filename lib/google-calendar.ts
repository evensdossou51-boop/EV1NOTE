import { DEFAULT_TIMEZONE } from "@/lib/constants";
import type { GoogleCalendarOption } from "@/lib/types";

interface CreateCalendarPayload {
  title: string;
  description: string;
  location: string | null;
  startTime: string;
  endTime: string;
  reminderMinutes: number;
  calendarId?: string | null;
  attendees?: string[];
  addGoogleMeet?: boolean;
  recurrenceRule?: string | null;
}

interface UpdateCalendarPayload {
  eventId: string;
  title: string;
  description: string;
  location: string | null;
  startTime: string;
  endTime: string;
  reminderMinutes: number;
  calendarId?: string | null;
  attendees?: string[];
  addGoogleMeet?: boolean;
}

export interface GoogleConflictItem {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  htmlLink: string | null;
}

export interface GoogleTodayEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  location: string | null;
  calendarId: string;
  calendarName: string;
  hangoutLink: string | null;
}

export interface GoogleRangeEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  location: string | null;
  htmlLink: string | null;
  hangoutLink: string | null;
  conferenceData: {
    entryPoints?: Array<{
      entryPointType?: string;
      uri?: string;
    }>;
  } | null;
  attendees: Array<{ email?: string | null }> | null;
  calendarId: string;
  calendarName: string;
}

interface FreeBusySlot {
  start: string;
  end: string;
}

function normalizeCalendarId(value?: string | null) {
  return value?.trim() || "primary";
}

function mapCalendarOption(item: {
  id: string;
  summary: string;
  description?: string;
  primary?: boolean;
  accessRole?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  timeZone?: string;
}): GoogleCalendarOption {
  const role = item.accessRole;
  return {
    id: item.id,
    summary: item.summary,
    description: item.description,
    primary: Boolean(item.primary),
    accessRole:
      role === "owner" || role === "writer" || role === "reader" || role === "freeBusyReader"
        ? role
        : "reader",
    backgroundColor: item.backgroundColor,
    foregroundColor: item.foregroundColor,
    timeZone: item.timeZone
  };
}

export async function listAllGoogleCalendars(accessToken: string) {
  const response = await fetch(
    "https://www.googleapis.com/calendar/v3/users/me/calendarList",
    {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar list failed: ${errorBody}`);
  }

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      summary: string;
      description?: string;
      primary?: boolean;
      accessRole?: string;
      backgroundColor?: string;
      foregroundColor?: string;
      timeZone?: string;
    }>;
  };

  const items = data.items ?? [];
  const mapped = items.map(mapCalendarOption);
  return mapped.sort((a, b) => {
    if (a.primary) return -1;
    if (b.primary) return 1;
    return a.summary.localeCompare(b.summary);
  });
}

export async function listGoogleCalendars(accessToken: string) {
  const allCalendars = await listAllGoogleCalendars(accessToken);
  const writableRoles = new Set(["owner", "writer"]);
  return allCalendars.filter((item) => writableRoles.has(item.accessRole));
}

async function listGoogleEventsInRange(
  accessToken: string,
  params: {
    calendarId: string;
    startTime: string;
    endTime: string;
    timeZone?: string;
  }
) {
  const url = new URL(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      params.calendarId
    )}/events`
  );
  url.searchParams.set("timeMin", params.startTime);
  url.searchParams.set("timeMax", params.endTime);
  url.searchParams.set("singleEvents", "true");
  url.searchParams.set("orderBy", "startTime");
  url.searchParams.set("maxResults", "250");
  if (params.timeZone) {
    url.searchParams.set("timeZone", params.timeZone);
  }

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar events fetch failed: ${errorBody}`);
  }

  const data = (await response.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      status?: string;
      htmlLink?: string;
      location?: string;
      hangoutLink?: string;
      conferenceData?: {
        entryPoints?: Array<{
          entryPointType?: string;
          uri?: string;
        }>;
      };
      attendees?: Array<{ email?: string | null }>;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (data.items ?? []).filter((item) => item.status !== "cancelled");
}

export async function getGoogleEventsInRange(
  accessToken: string,
  params: {
    calendarId?: string | null;
    calendarIds?: string[] | null;
    startTime: string;
    endTime: string;
    timeZone?: string | null;
  }
) {
  let calendars: Array<{ id: string; summary: string }> = [];
  if (params.calendarIds && params.calendarIds.length > 0) {
    const allCalendars = await listAllGoogleCalendars(accessToken);
    const selectedSet = new Set(params.calendarIds);
    calendars = allCalendars
      .filter((calendar) => selectedSet.has(calendar.id))
      .map((calendar) => ({ id: calendar.id, summary: calendar.summary }));
  } else if (params.calendarId && params.calendarId !== "all") {
    calendars = [{ id: params.calendarId, summary: params.calendarId }];
  } else {
    const allCalendars = await listAllGoogleCalendars(accessToken);
    calendars = allCalendars.map((calendar) => ({
      id: calendar.id,
      summary: calendar.summary
    }));
  }

  const allEvents = await Promise.all(
    calendars.map(async (calendar) => {
      const events = await listGoogleEventsInRange(accessToken, {
        calendarId: calendar.id,
        startTime: params.startTime,
        endTime: params.endTime,
        timeZone: params.timeZone ?? DEFAULT_TIMEZONE
      });

      return events.map<GoogleRangeEvent>((event) => ({
        id: event.id,
        title: event.summary ?? "Untitled Event",
        start: event.start?.dateTime ?? event.start?.date ?? null,
        end: event.end?.dateTime ?? event.end?.date ?? null,
        location: event.location ?? null,
        htmlLink: event.htmlLink ?? null,
        hangoutLink: event.hangoutLink ?? null,
        conferenceData: event.conferenceData ?? null,
        attendees: event.attendees ?? null,
        calendarId: calendar.id,
        calendarName: calendar.summary
      }));
    })
  );

  return allEvents
    .flat()
    .sort((a, b) => +new Date(a.start ?? 0) - +new Date(b.start ?? 0));
}

function dayBoundsIso(timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  });
  const parts = formatter.formatToParts(new Date());
  const year = parts.find((part) => part.type === "year")?.value ?? "1970";
  const month = parts.find((part) => part.type === "month")?.value ?? "01";
  const day = parts.find((part) => part.type === "day")?.value ?? "01";
  const start = new Date(`${year}-${month}-${day}T00:00:00-05:00`).toISOString();
  const end = new Date(`${year}-${month}-${day}T23:59:59-05:00`).toISOString();
  return { start, end };
}

export async function getGoogleTodayEvents(
  accessToken: string,
  params: {
    calendarId?: string | null;
    timeZone?: string | null;
  }
) {
  const timeZone = params.timeZone ?? DEFAULT_TIMEZONE;
  const { start, end } = dayBoundsIso(timeZone);

  const calendars =
    params.calendarId && params.calendarId !== "all"
      ? [{ id: params.calendarId, summary: params.calendarId }]
      : await listAllGoogleCalendars(accessToken);

  const allEvents = await Promise.all(
    calendars.map(async (calendar) => {
      const events = await listGoogleEventsInRange(accessToken, {
        calendarId: calendar.id,
        startTime: start,
        endTime: end,
        timeZone
      });
      return events.map<GoogleTodayEvent>((event) => ({
        id: event.id,
        title: event.summary ?? "Untitled Event",
        start: event.start?.dateTime ?? event.start?.date ?? null,
        end: event.end?.dateTime ?? event.end?.date ?? null,
        location: event.location ?? null,
        calendarId: calendar.id,
        calendarName: calendar.summary,
        hangoutLink: event.hangoutLink ?? null
      }));
    })
  );

  return allEvents
    .flat()
    .sort((a, b) => +new Date(a.start ?? 0) - +new Date(b.start ?? 0));
}

export async function findCalendarConflicts(
  accessToken: string,
  params: {
    calendarId?: string | null;
    startTime: string;
    endTime: string;
  }
) {
  const calendarId = normalizeCalendarId(params.calendarId);
  const items = await listGoogleEventsInRange(accessToken, {
    calendarId,
    startTime: params.startTime,
    endTime: params.endTime
  });

  const conflicts: GoogleConflictItem[] = items.map((item) => ({
    id: item.id,
    title: item.summary ?? "Busy",
    start: item.start?.dateTime ?? item.start?.date ?? null,
    end: item.end?.dateTime ?? item.end?.date ?? null,
    htmlLink: item.htmlLink ?? null
  }));

  return conflicts;
}

function toMinutes(iso: string) {
  return Math.floor(new Date(iso).getTime() / 60000);
}

function toIso(minutes: number) {
  return new Date(minutes * 60000).toISOString();
}

function findAlternateTimeSlots(
  busySlots: FreeBusySlot[],
  startTime: string,
  endTime: string
) {
  const duration = toMinutes(endTime) - toMinutes(startTime);
  const baseStart = toMinutes(startTime);
  const suggestions: Array<{ startDateTime: string; endDateTime: string }> = [];
  const sorted = busySlots
    .map((slot) => ({
      start: toMinutes(slot.start),
      end: toMinutes(slot.end)
    }))
    .sort((a, b) => a.start - b.start);

  for (let offset = 30; offset <= 8 * 60 && suggestions.length < 3; offset += 30) {
    const candidateStart = baseStart + offset;
    const candidateEnd = candidateStart + duration;
    const overlaps = sorted.some(
      (slot) => Math.max(slot.start, candidateStart) < Math.min(slot.end, candidateEnd)
    );
    if (!overlaps) {
      suggestions.push({
        startDateTime: toIso(candidateStart),
        endDateTime: toIso(candidateEnd)
      });
    }
  }

  return suggestions;
}

export async function checkCalendarConflict(
  accessToken: string,
  params: {
    calendarId?: string | null;
    startTime: string;
    endTime: string;
    timeZone?: string | null;
  }
) {
  const calendarId = normalizeCalendarId(params.calendarId);

  const response = await fetch("https://www.googleapis.com/calendar/v3/freeBusy", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      timeMin: params.startTime,
      timeMax: params.endTime,
      timeZone: params.timeZone ?? DEFAULT_TIMEZONE,
      items: [{ id: calendarId }]
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar freebusy failed: ${errorBody}`);
  }

  const data = (await response.json()) as {
    calendars?: Record<string, { busy?: FreeBusySlot[] }>;
  };
  const busySlots = data.calendars?.[calendarId]?.busy ?? [];
  const conflict = busySlots.length > 0;
  const conflicts = conflict
    ? await findCalendarConflicts(accessToken, {
        calendarId,
        startTime: params.startTime,
        endTime: params.endTime
      })
    : [];

  return {
    conflict,
    busy: busySlots,
    conflicts,
    suggestedAlternates: findAlternateTimeSlots(
      busySlots,
      params.startTime,
      params.endTime
    )
  };
}

export async function createGoogleCalendarEvent(
  accessToken: string,
  payload: CreateCalendarPayload
) {
  const calendarId = normalizeCalendarId(payload.calendarId);
  const attendeeList = payload.attendees?.filter(Boolean) ?? [];

  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events?conferenceDataVersion=1`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        summary: payload.title,
        description: payload.description,
        location: payload.location ?? undefined,
        start: {
          dateTime: payload.startTime,
          timeZone: DEFAULT_TIMEZONE
        },
        end: {
          dateTime: payload.endTime,
          timeZone: DEFAULT_TIMEZONE
        },
        attendees:
          attendeeList.length > 0
            ? attendeeList.map((email) => ({
                email
              }))
            : undefined,
        conferenceData:
          payload.addGoogleMeet
            ? {
                createRequest: {
                  requestId: crypto.randomUUID(),
                  conferenceSolutionKey: { type: "hangoutsMeet" }
                }
              }
            : undefined,
        reminders: {
          useDefault: false,
          overrides: [{ method: "popup", minutes: payload.reminderMinutes }]
        },
        recurrence: payload.recurrenceRule ? [payload.recurrenceRule] : undefined
      })
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar insert failed: ${errorBody}`);
  }

  const data = await response.json();
  return data as { id: string; htmlLink?: string; hangoutLink?: string | null };
}

export async function updateGoogleCalendarEvent(
  accessToken: string,
  payload: UpdateCalendarPayload
) {
  const calendarId = normalizeCalendarId(payload.calendarId);
  const attendeeList = payload.attendees?.filter(Boolean) ?? [];
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      calendarId
    )}/events/${encodeURIComponent(payload.eventId)}?conferenceDataVersion=1`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        summary: payload.title,
        description: payload.description,
        location: payload.location ?? undefined,
        start: {
          dateTime: payload.startTime,
          timeZone: DEFAULT_TIMEZONE
        },
        end: {
          dateTime: payload.endTime,
          timeZone: DEFAULT_TIMEZONE
        },
        attendees:
          attendeeList.length > 0
            ? attendeeList.map((email) => ({
                email
              }))
            : undefined,
        conferenceData:
          payload.addGoogleMeet
            ? {
                createRequest: {
                  requestId: crypto.randomUUID(),
                  conferenceSolutionKey: { type: "hangoutsMeet" }
                }
              }
            : undefined,
        reminders: {
          useDefault: false,
          overrides: [{ method: "popup", minutes: payload.reminderMinutes }]
        }
      })
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar update failed: ${errorBody}`);
  }

  const data = await response.json();
  return data as { id: string; htmlLink?: string };
}

export async function deleteGoogleCalendarEvent(
  accessToken: string,
  googleEventId: string,
  calendarId?: string | null
) {
  const resolvedCalendarId = normalizeCalendarId(calendarId);
  const response = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(
      resolvedCalendarId
    )}/events/${encodeURIComponent(googleEventId)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!response.ok && response.status !== 404) {
    const errorBody = await response.text();
    throw new Error(`Google Calendar delete failed: ${errorBody}`);
  }
}
