import type { GoogleCalendarOption } from "@/lib/types";

export interface TodayEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  location: string | null;
  calendarId: string;
  calendarName: string;
  hangoutLink: string | null;
}

export interface RangeEvent {
  id: string;
  title: string;
  start: string | null;
  end: string | null;
  location: string | null;
  htmlLink: string | null;
  hangoutLink: string | null;
  calendarId: string;
  calendarName: string;
}

export interface ConflictCheckResult {
  conflict: boolean;
  conflicts: Array<{
    id: string;
    title: string;
    start: string | null;
    end: string | null;
    htmlLink: string | null;
  }>;
  suggestedAlternates: Array<{
    startDateTime: string;
    endDateTime: string;
  }>;
}

export async function fetchGoogleCalendars() {
  const response = await fetch("/api/google/calendars");
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? "Unable to load calendars.");
  }
  return payload.calendars as GoogleCalendarOption[];
}

export async function fetchTodayEvents(calendarId?: string, timeZone?: string) {
  const url = new URL("/api/google/events/today", window.location.origin);
  if (calendarId) url.searchParams.set("calendarId", calendarId);
  if (timeZone) url.searchParams.set("timeZone", timeZone);
  const response = await fetch(url.toString());
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? "Unable to load today events.");
  }
  return payload.events as TodayEvent[];
}

export async function fetchRangeEvents(params: {
  startDateTime: string;
  endDateTime: string;
  calendarId?: string;
  calendarIds?: string[];
  timeZone?: string;
}) {
  const url = new URL("/api/google/events/range", window.location.origin);
  url.searchParams.set("startDateTime", params.startDateTime);
  url.searchParams.set("endDateTime", params.endDateTime);
  if (params.calendarId) url.searchParams.set("calendarId", params.calendarId);
  if (params.calendarIds && params.calendarIds.length > 0) {
    url.searchParams.set("calendarIds", params.calendarIds.join(","));
  }
  if (params.timeZone) url.searchParams.set("timeZone", params.timeZone);
  const response = await fetch(url.toString(), { cache: "no-store" });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? "Unable to load Google calendar events.");
  }
  return (payload.events ?? []) as RangeEvent[];
}

export async function createGoogleEvent(payload: {
  calendarId: string;
  title: string;
  description: string;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
  attendees?: string[];
  reminderMinutes?: number;
  addGoogleMeet?: boolean;
}) {
  const response = await fetch("/api/google/events/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? "Unable to create event.");
  }
  return body;
}

export async function checkGoogleEventConflict(payload: {
  calendarId: string;
  startDateTime: string;
  endDateTime: string;
  timeZone: string;
}) {
  const response = await fetch("/api/google/events/check-conflict", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  const body = await response.json();
  if (!response.ok) {
    throw new Error(body.error ?? "Unable to check conflict.");
  }
  return body as ConflictCheckResult;
}
