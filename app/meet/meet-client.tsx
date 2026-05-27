"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import type { GoogleCalendarOption } from "@/lib/types";
import { checkGoogleEventConflict, fetchGoogleCalendars } from "@/services/google/calendar";
import {
  createMeetEvent,
  deleteMeetEvent,
  fetchMeetEvents,
  type MeetEventItem,
  updateMeetEvent
} from "@/services/google/meet";

type FormState = {
  title: string;
  description: string;
  location: string;
  date: string;
  time: string;
  durationMinutes: number;
  attendees: string;
  reminderMinutes: number;
};

const EMPTY_FORM: FormState = {
  title: "",
  description: "",
  location: "",
  date: "",
  time: "",
  durationMinutes: 60,
  attendees: "",
  reminderMinutes: 15
};

function isWritable(calendar: GoogleCalendarOption) {
  return calendar.accessRole === "owner" || calendar.accessRole === "writer";
}

function toLocalDate(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function toLocalTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatLabel(iso: string | null) {
  if (!iso) return "No time";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function parseAttendees(raw: string) {
  return raw
    .split(/[,\n; ]+/)
    .map((value) => value.trim())
    .filter((value) => value.includes("@"));
}

function buildStartEndIso(form: FormState) {
  if (!form.date || !form.time) {
    throw new Error("Choose date and time.");
  }
  const start = new Date(`${form.date}T${form.time}:00`);
  if (Number.isNaN(start.getTime())) {
    throw new Error("Invalid date or time.");
  }
  const end = new Date(start.getTime() + form.durationMinutes * 60000);
  return {
    startDateTime: start.toISOString(),
    endDateTime: end.toISOString()
  };
}

export function MeetClient() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [selectedCalendarId, setSelectedCalendarId] = useState("all");
  const [timeZone, setTimeZone] = useState(DEFAULT_TIMEZONE);
  const [events, setEvents] = useState<MeetEventItem[]>([]);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [editingEvent, setEditingEvent] = useState<MeetEventItem | null>(null);

  const writableCalendar = useMemo(() => {
    const selected = calendars.find((calendar) => calendar.id === selectedCalendarId);
    if (selected && isWritable(selected)) return selected;
    return (
      calendars.find((calendar) => calendar.primary && isWritable(calendar)) ??
      calendars.find((calendar) => isWritable(calendar)) ??
      null
    );
  }, [calendars, selectedCalendarId]);

  async function loadAll() {
    setLoading(true);
    setError(null);
    try {
      const [calendarList, meetEvents] = await Promise.all([
        fetchGoogleCalendars(),
        fetchMeetEvents({
          calendarId: selectedCalendarId,
          timeZone,
          days: 14,
          meetOnly: false
        })
      ]);

      setCalendars(calendarList);
      if (!calendarList.some((calendar) => calendar.id === selectedCalendarId)) {
        const nextDefault =
          calendarList.find((calendar) => calendar.primary)?.id ??
          calendarList.find((calendar) => isWritable(calendar))?.id ??
          "all";
        setSelectedCalendarId(nextDefault);
      }
      setEvents(meetEvents);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Meet workspace.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  useEffect(() => {
    if (loading) return;
    void (async () => {
      try {
        const meetEvents = await fetchMeetEvents({
          calendarId: selectedCalendarId,
          timeZone,
          days: 14,
          meetOnly: false
        });
        setEvents(meetEvents);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Could not refresh Meet events.");
      }
    })();
  }, [selectedCalendarId, timeZone]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingEvent(null);
  }

  function startEdit(event: MeetEventItem) {
    const start = event.start ?? new Date().toISOString();
    const end = event.end ? new Date(event.end) : new Date(new Date(start).getTime() + 3600000);
    const startDate = toLocalDate(start);
    const startTime = toLocalTime(start);
    const duration = Math.max(15, Math.round((end.getTime() - new Date(start).getTime()) / 60000));

    setEditingEvent(event);
    setSelectedCalendarId(event.calendarId);
    setForm({
      title: event.title,
      description: "",
      location: event.location ?? "",
      date: startDate,
      time: startTime,
      durationMinutes: duration,
      attendees: event.attendees.join(", "),
      reminderMinutes: 15
    });
    setMessage(null);
    setError(null);
  }

  async function submitForm() {
    setSaving(true);
    setError(null);
    setMessage(null);
    try {
      const calendarIdForWrite = writableCalendar?.id ?? "primary";
      const { startDateTime, endDateTime } = buildStartEndIso(form);
      const attendees = parseAttendees(form.attendees);

      const conflict = await checkGoogleEventConflict({
        calendarId: calendarIdForWrite,
        startDateTime,
        endDateTime,
        timeZone
      });

      if (conflict.conflict) {
        const alternatives =
          conflict.suggestedAlternates?.length > 0
            ? ` Suggested: ${conflict.suggestedAlternates
                .slice(0, 3)
                .map((slot) => formatLabel(slot.startDateTime))
                .join(", ")}`
            : "";
        const proceed = window.confirm(
          `You already have a conflict at this time.${alternatives} Do you still want to continue?`
        );
        if (!proceed) {
          setSaving(false);
          return;
        }
      }

      if (editingEvent) {
        await updateMeetEvent(editingEvent.id, {
          calendarId: calendarIdForWrite,
          title: form.title.trim(),
          description: form.description.trim(),
          location: form.location.trim() || null,
          startDateTime,
          endDateTime,
          timeZone,
          attendees,
          reminderMinutes: form.reminderMinutes,
          addGoogleMeet: true
        });
        setMessage("Meeting updated.");
      } else {
        await createMeetEvent({
          calendarId: calendarIdForWrite,
          title: form.title.trim(),
          description: form.description.trim(),
          location: form.location.trim() || null,
          startDateTime,
          endDateTime,
          timeZone,
          attendees,
          reminderMinutes: form.reminderMinutes
        });
        setMessage("Meeting created with Google Meet.");
      }

      resetForm();
      const refreshed = await fetchMeetEvents({
        calendarId: selectedCalendarId,
        timeZone,
        days: 14,
        meetOnly: false
      });
      setEvents(refreshed);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Could not save meeting.");
    } finally {
      setSaving(false);
    }
  }

  async function cancelMeeting(event: MeetEventItem) {
    const confirmed = window.confirm("Cancel this meeting from Google Calendar?");
    if (!confirmed) return;
    setDeletingId(event.id);
    setError(null);
    setMessage(null);
    try {
      await deleteMeetEvent(event.id, event.calendarId);
      setEvents((prev) => prev.filter((item) => item.id !== event.id));
      if (editingEvent?.id === event.id) resetForm();
      setMessage("Meeting canceled.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not cancel meeting.");
    } finally {
      setDeletingId(null);
    }
  }

  if (loading) {
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Loading Meet workspace...
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {error ? (
        <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>
      ) : null}

      <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
        <h3 className="text-base font-semibold text-ink">
          {editingEvent ? "Edit Meet event" : "Create Meet event"}
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Schedule, add attendees, and auto-generate a Google Meet link.
        </p>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <label className="text-sm text-slate-600">
            Calendar
            <select
              value={selectedCalendarId}
              onChange={(event) => setSelectedCalendarId(event.target.value)}
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            >
              <option value="all">All Calendars</option>
              {calendars.map((calendar) => (
                <option key={calendar.id} value={calendar.id}>
                  {calendar.summary}
                  {calendar.primary ? " (Primary)" : ""}
                  {!isWritable(calendar) ? " - Read-only" : ""}
                </option>
              ))}
            </select>
          </label>

          <label className="text-sm text-slate-600">
            Time zone
            <select
              value={timeZone}
              onChange={(event) => setTimeZone(event.target.value)}
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            >
              <option value={DEFAULT_TIMEZONE}>(GMT-05:00) Eastern Time (ET)</option>
            </select>
          </label>

          <label className="text-sm text-slate-600 md:col-span-2">
            Title
            <input
              value={form.title}
              onChange={(event) => setForm((prev) => ({ ...prev, title: event.target.value }))}
              placeholder="Project review with team"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600">
            Date
            <input
              type="date"
              value={form.date}
              onChange={(event) => setForm((prev) => ({ ...prev, date: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600">
            Time
            <input
              type="time"
              value={form.time}
              onChange={(event) => setForm((prev) => ({ ...prev, time: event.target.value }))}
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600">
            Duration (minutes)
            <input
              type="number"
              min={15}
              step={15}
              value={form.durationMinutes}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, durationMinutes: Number(event.target.value) || 60 }))
              }
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600">
            Reminder (minutes before)
            <input
              type="number"
              min={0}
              max={40320}
              value={form.reminderMinutes}
              onChange={(event) =>
                setForm((prev) => ({ ...prev, reminderMinutes: Number(event.target.value) || 15 }))
              }
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600 md:col-span-2">
            Attendees (emails separated by comma)
            <input
              value={form.attendees}
              onChange={(event) => setForm((prev) => ({ ...prev, attendees: event.target.value }))}
              placeholder="john@company.com, sarah@company.com"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600 md:col-span-2">
            Location (optional)
            <input
              value={form.location}
              onChange={(event) => setForm((prev) => ({ ...prev, location: event.target.value }))}
              placeholder="Conference Room A"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="text-sm text-slate-600 md:col-span-2">
            Description
            <textarea
              value={form.description}
              onChange={(event) => setForm((prev) => ({ ...prev, description: event.target.value }))}
              rows={3}
              placeholder="Agenda, notes, and goals."
              className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            onClick={() => void submitForm()}
            disabled={saving || !form.title.trim()}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          >
            {saving ? "Saving..." : editingEvent ? "Update meeting" : "Create meeting"}
          </button>
          {editingEvent ? (
            <button
              onClick={resetForm}
              disabled={saving}
              className="rounded-xl border border-border bg-white px-4 py-2 text-sm text-slate-700"
            >
              Cancel edit
            </button>
          ) : null}
          <button
            onClick={() => void loadAll()}
            disabled={saving}
            className="rounded-xl border border-border bg-white px-4 py-2 text-sm text-slate-700"
          >
            Refresh
          </button>
        </div>
      </section>

      <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-ink">Upcoming Meet events</h3>
          <p className="text-xs text-slate-500">Next 14 days</p>
        </div>

        {events.length === 0 ? (
          <div className="mt-3">
            <EmptyState
              title="No upcoming Meet events"
              description="Create one above, or refresh after connecting Google Calendar."
            />
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {events.map((event) => (
              <article
                key={`${event.calendarId}-${event.id}`}
                className="rounded-xl border border-border bg-white p-3"
              >
                <div className="flex flex-col gap-2 md:flex-row md:items-start md:justify-between">
                  <div>
                    <h4 className="font-medium text-slate-900">{event.title}</h4>
                    <p className="mt-1 text-xs text-slate-500">
                      {formatLabel(event.start)} - {formatLabel(event.end)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {event.calendarName}
                      {event.location ? ` • ${event.location}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {event.hangoutLink ? (
                      <a
                        href={event.hangoutLink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Join Meet
                      </a>
                    ) : (
                      <span className="rounded-lg bg-amber-100 px-3 py-1.5 text-xs text-amber-700">
                        Meet link pending
                      </span>
                    )}
                    {event.htmlLink ? (
                      <a
                        href={event.htmlLink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700"
                      >
                        Open in Calendar
                      </a>
                    ) : null}
                    <button
                      onClick={() => startEdit(event)}
                      className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => void cancelMeeting(event)}
                      disabled={deletingId === event.id}
                      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs text-rose-700 disabled:opacity-60"
                    >
                      {deletingId === event.id ? "Canceling..." : "Cancel meeting"}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

