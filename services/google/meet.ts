export interface MeetEventItem {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  location: string | null;
  htmlLink: string | null;
  hangoutLink: string | null;
  calendarId: string;
  calendarName: string;
  attendees: string[];
}

export async function fetchMeetEvents(params?: {
  calendarId?: string;
  timeZone?: string;
  days?: number;
  meetOnly?: boolean;
}) {
  const url = new URL("/api/google/meet/events", window.location.origin);
  if (params?.calendarId) url.searchParams.set("calendarId", params.calendarId);
  if (params?.timeZone) url.searchParams.set("timeZone", params.timeZone);
  if (params?.days) url.searchParams.set("days", String(params.days));
  if (params?.meetOnly === false) url.searchParams.set("meetOnly", "false");

  const response = await fetch(url.toString(), { cache: "no-store" });
  const body = (await response.json()) as {
    error?: string;
    events?: MeetEventItem[];
  };
  if (!response.ok) {
    throw new Error(body.error ?? "Could not load Meet events.");
  }
  return body.events ?? [];
}

export async function createMeetEvent(payload: {
  calendarId: string;
  title: string;
  description: string;
  location?: string | null;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
  attendees: string[];
  reminderMinutes: number;
}) {
  const response = await fetch("/api/google/meet/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? "Could not create Meet event.");
  }
  return body as { eventId: string; htmlLink: string | null; calendarId: string };
}

export async function updateMeetEvent(
  eventId: string,
  payload: {
    calendarId: string;
    title: string;
    description: string;
    location?: string | null;
    startDateTime: string;
    endDateTime: string;
    timeZone: string;
    attendees: string[];
    reminderMinutes: number;
    addGoogleMeet?: boolean;
  }
) {
  const response = await fetch(`/api/google/meet/events/${encodeURIComponent(eventId)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? "Could not update Meet event.");
  }
  return body as { eventId: string; htmlLink: string | null; calendarId: string };
}

export async function deleteMeetEvent(eventId: string, calendarId: string) {
  const response = await fetch(`/api/google/meet/events/${encodeURIComponent(eventId)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ calendarId })
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? "Could not cancel Meet event.");
  }
}

