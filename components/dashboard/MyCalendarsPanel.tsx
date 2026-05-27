import { Check } from "lucide-react";
import type { GoogleCalendarOption } from "@/lib/types";

interface MyCalendarsPanelProps {
  calendars: GoogleCalendarOption[];
  loading: boolean;
  error: string | null;
  selectedCalendarId?: string;
  onCalendarSelect?: (id: string) => void;
  selectionMode?: "single" | "multiple";
  selectedCalendarIds?: string[];
  onCalendarToggle?: (id: string) => void;
}

function calendarDotColor(color?: string) {
  return color && color.trim().length > 0 ? color : "#6366f1";
}

export function MyCalendarsPanel({
  calendars,
  loading,
  error,
  selectedCalendarId,
  onCalendarSelect,
  selectionMode = "single",
  selectedCalendarIds = [],
  onCalendarToggle
}: MyCalendarsPanelProps) {
  const rows = [
    ...(selectionMode === "single"
      ? [
          {
            id: "all",
            name: "All Calendars",
            subtitle: "View events from all calendars",
            color: "#4f46e5",
            readOnly: false
          }
        ]
      : []),
    ...calendars.map((calendar) => ({
      id: calendar.id,
      name: `${calendar.summary}${calendar.primary ? " (Primary)" : ""}`,
      subtitle:
        calendar.description?.trim() ||
        calendar.timeZone ||
        (calendar.accessRole === "reader" || calendar.accessRole === "freeBusyReader"
          ? "Read-only"
          : "Writable"),
      color: calendarDotColor(calendar.backgroundColor),
      readOnly: calendar.accessRole === "reader" || calendar.accessRole === "freeBusyReader"
    }))
  ];

  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">My calendars</h3>
        <a href="/settings" className="text-sm font-medium text-indigo-700">
          Manage
        </a>
      </div>

      <div className="mt-3 space-y-2">
        {loading ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
            Loading calendars...
          </p>
        ) : rows.length === 0 || (selectionMode === "single" && rows.length === 1) ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
            No calendars found.
          </p>
        ) : (
          rows.map((row) => {
            const selected =
              selectionMode === "multiple"
                ? selectedCalendarIds.includes(row.id)
                : selectedCalendarId === row.id;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => {
                  if (selectionMode === "multiple") {
                    onCalendarToggle?.(row.id);
                    return;
                  }
                  onCalendarSelect?.(row.id);
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition ${
                  selected ? "bg-indigo-50" : "hover:bg-slate-50"
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-md border ${
                    selected ? "border-indigo-500 bg-indigo-500 text-white" : "border-slate-300 bg-white"
                  }`}
                  style={!selected ? { borderColor: row.color } : undefined}
                >
                  {selected ? <Check className="h-4 w-4" /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900">{row.name}</span>
                  <span className="block truncate text-xs text-slate-500">
                    {row.subtitle}
                    {row.readOnly ? " • Read-only" : ""}
                  </span>
                </span>
              </button>
            );
          })
        )}
      </div>

      {error ? <p className="mt-2 text-xs text-slate-500">Sign in with Google again to load your calendars.</p> : null}
      <a
        href="/settings"
        className="mt-3 inline-block rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700"
      >
        + Add calendar
      </a>
    </section>
  );
}
