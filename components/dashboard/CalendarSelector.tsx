import type { GoogleCalendarOption } from "@/lib/types";

interface CalendarSelectorProps {
  calendars: GoogleCalendarOption[];
  loading: boolean;
  error: string | null;
  selectedCalendarId: string;
  selectedTimeZone: string;
  onCalendarChange: (value: string) => void;
  onTimeZoneChange: (value: string) => void;
  disabled?: boolean;
}

function isWritable(calendar: GoogleCalendarOption) {
  return calendar.accessRole === "owner" || calendar.accessRole === "writer";
}

export function CalendarSelector({
  calendars,
  loading,
  error,
  selectedCalendarId,
  selectedTimeZone,
  onCalendarChange,
  onTimeZoneChange,
  disabled
}: CalendarSelectorProps) {
  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-sm text-slate-700">
          Calendar
          <select
            value={selectedCalendarId}
            onChange={(event) => onCalendarChange(event.target.value)}
            disabled={disabled || loading}
            className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-slate-800"
          >
            <option value="all">All Calendars - View events from all your calendars</option>
            {calendars.map((calendar) => (
              <option key={calendar.id} value={calendar.id}>
                {calendar.summary}
                {calendar.primary ? " (Primary)" : ""}
                {!isWritable(calendar) ? " - Read-only" : ""}
              </option>
            ))}
            <option value="add_calendar">+ Add calendar</option>
          </select>
        </label>
        <label className="text-sm text-slate-700">
          Time zone
          <select
            value={selectedTimeZone}
            onChange={(event) => onTimeZoneChange(event.target.value)}
            className="mt-1 w-full rounded-xl border border-border bg-white px-3 py-2 text-sm text-slate-800"
          >
            <option value="America/New_York">(GMT-05:00) Eastern Time (ET)</option>
          </select>
        </label>
      </div>

      <div className="mt-2 text-xs text-slate-500">
        {loading
          ? "Loading calendars..."
          : calendars.length === 0
            ? "No calendars found."
            : "Read-only calendars cannot be used for event creation."}
      </div>
      {error ? <p className="mt-2 text-xs text-red-600">{error}</p> : null}
    </section>
  );
}
