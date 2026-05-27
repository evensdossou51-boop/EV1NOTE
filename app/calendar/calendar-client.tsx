"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime } from "@/lib/date";
import { DEFAULT_TIMEZONE } from "@/lib/constants";
import { EmptyState } from "@/components/empty-state";
import type { CalendarItemRow, GoogleCalendarOption } from "@/lib/types";
import {
  fetchGoogleCalendars,
  fetchRangeEvents,
  type RangeEvent
} from "@/services/google/calendar";

type DisplayEvent = {
  key: string;
  title: string;
  start: string;
  end: string;
  location: string | null;
  status: "pending" | "completed";
  source: "local" | "google";
  localItem?: CalendarItemRow;
  htmlLink?: string | null;
  calendarName?: string;
};

type ViewMode = "week" | "month";

type WeekSegment = {
  event: DisplayEvent;
  top: number;
  height: number;
};

const HOUR_HEIGHT = 62;
const MIN_EVENT_HEIGHT = 24;
const CALENDAR_SELECTION_STORAGE_KEY = "easynote_calendar_selected_ids";
const CALENDAR_SELECTION_EVENT = "easynote:calendar-selection-changed";

function startOfDay(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfWeekMonday(date: Date) {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const start = new Date(date);
  start.setDate(date.getDate() + diff);
  return startOfDay(start);
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(date.getDate() + days);
  return next;
}

function toDayKey(date: Date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function monthLabel(date: Date) {
  return date.toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function weekRangeLabel(weekStart: Date) {
  const weekEnd = addDays(weekStart, 6);
  const startPart = weekStart.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  });
  const endPart = weekEnd.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  return `${startPart} - ${endPart}`;
}

function weekdayLabels() {
  return ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
}

function buildMonthGrid(monthAnchor: Date) {
  const firstDay = new Date(monthAnchor.getFullYear(), monthAnchor.getMonth(), 1);
  const start = new Date(firstDay);
  start.setDate(firstDay.getDate() - firstDay.getDay());

  const cells: Date[] = [];
  for (let i = 0; i < 42; i += 1) {
    cells.push(addDays(start, i));
  }
  return cells;
}

function gridRangeForMonth(monthAnchor: Date) {
  const cells = buildMonthGrid(monthAnchor);
  const start = new Date(cells[0]);
  start.setHours(0, 0, 0, 0);
  const end = new Date(cells[cells.length - 1]);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function gridRangeForWeek(weekAnchor: Date) {
  const start = startOfWeekMonday(weekAnchor);
  const end = addDays(start, 6);
  end.setHours(23, 59, 59, 999);
  return { start, end };
}

function mapLocalEvent(item: CalendarItemRow): DisplayEvent {
  return {
    key: `local-${item.id}`,
    title: item.title,
    start: item.start_time,
    end: item.end_time,
    location: item.location ?? null,
    status: item.status,
    source: "local",
    localItem: item
  };
}

function mapGoogleEvent(item: RangeEvent): DisplayEvent {
  return {
    key: `google-${item.calendarId}-${item.id}-${item.start ?? "na"}`,
    title: item.title,
    start: item.start ?? "",
    end: item.end ?? item.start ?? "",
    location: item.location ?? null,
    status: "pending",
    source: "google",
    htmlLink: item.htmlLink,
    calendarName: item.calendarName
  };
}

function canMergeByGoogleId(local: CalendarItemRow) {
  return Boolean(local.google_calendar_event_id) && Boolean(local.start_time);
}

function minutesFromMidnight(date: Date) {
  return date.getHours() * 60 + date.getMinutes();
}

function formatTimeLabel(hour: number) {
  const period = hour >= 12 ? "PM" : "AM";
  const base = hour % 12 || 12;
  return `${base} ${period}`;
}

function formatEventTime(iso: string) {
  return new Date(iso).toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit"
  });
}

function eventCardClass(event: DisplayEvent) {
  if (event.status === "completed") {
    return "border-green-200 bg-green-50 text-green-800";
  }
  if (event.source === "google") {
    return "border-indigo-300 bg-indigo-100/90 text-indigo-950";
  }
  return "border-slate-300 bg-slate-100/95 text-slate-900";
}

function monthEventPillClass(event: DisplayEvent) {
  if (event.status === "completed") return "bg-green-50 text-green-700";
  if (event.source === "google") return "bg-indigo-50 text-indigo-700";
  return "bg-white/95 text-slate-700";
}

export function CalendarClient({
  initialItems
}: {
  initialItems: CalendarItemRow[];
}) {
  const [items, setItems] = useState(initialItems);
  const [googleEvents, setGoogleEvents] = useState<RangeEvent[]>([]);
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [selectedGoogleCalendarIds, setSelectedGoogleCalendarIds] = useState<string[]>([]);
  const [timeZone, setTimeZone] = useState(DEFAULT_TIMEZONE);
  const [viewMode, setViewMode] = useState<ViewMode>("week");

  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [googleLoadError, setGoogleLoadError] = useState<string | null>(null);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [repairing, setRepairing] = useState(false);

  const now = new Date();
  const [visibleAnchor, setVisibleAnchor] = useState(startOfDay(now));
  const [selectedDay, setSelectedDay] = useState(startOfDay(now));

  const weekStart = startOfWeekMonday(visibleAnchor);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDays(weekStart, index)),
    [weekStart]
  );

  useEffect(() => {
    let cancelled = false;

    async function loadCalendars() {
      try {
        const list = await fetchGoogleCalendars();
        if (cancelled) return;
        setCalendars(list);
        const validIds = new Set(list.map((calendar) => calendar.id));
        const storedRaw =
          typeof window === "undefined"
            ? null
            : localStorage.getItem(CALENDAR_SELECTION_STORAGE_KEY);
        let storedIds: string[] = [];
        if (storedRaw) {
          try {
            const parsed = JSON.parse(storedRaw) as unknown;
            if (Array.isArray(parsed)) {
              storedIds = parsed.filter(
                (value): value is string =>
                  typeof value === "string" && validIds.has(value)
              );
            }
          } catch {
            storedIds = [];
          }
        }
        const nextIds = storedIds.length > 0 ? storedIds : list.map((calendar) => calendar.id);
        setSelectedGoogleCalendarIds(nextIds);
      } catch (loadError) {
        if (cancelled) return;
        setGoogleLoadError(
          loadError instanceof Error ? loadError.message : "Could not load Google calendars."
        );
      }
    }

    void loadCalendars();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    function applySelection(rawIds: unknown) {
      if (!Array.isArray(rawIds)) return;
      const validIds = new Set(calendars.map((calendar) => calendar.id));
      const next = rawIds.filter(
        (value): value is string => typeof value === "string" && validIds.has(value)
      );
      setSelectedGoogleCalendarIds(next);
    }

    function handleCalendarSelectionChange(event: Event) {
      const detail = (event as CustomEvent<{ selectedCalendarIds?: unknown }>).detail;
      applySelection(detail?.selectedCalendarIds);
    }

    function handleStorage(event: StorageEvent) {
      if (event.key !== CALENDAR_SELECTION_STORAGE_KEY) return;
      try {
        applySelection(event.newValue ? JSON.parse(event.newValue) : []);
      } catch {
        applySelection([]);
      }
    }

    window.addEventListener(CALENDAR_SELECTION_EVENT, handleCalendarSelectionChange as EventListener);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(
        CALENDAR_SELECTION_EVENT,
        handleCalendarSelectionChange as EventListener
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, [calendars]);

  useEffect(() => {
    let cancelled = false;

    async function loadGoogleEvents() {
      setGoogleLoading(true);
      setGoogleLoadError(null);
      try {
        if (selectedGoogleCalendarIds.length === 0) {
          if (!cancelled) {
            setGoogleEvents([]);
            setGoogleLoading(false);
          }
          return;
        }
        const range =
          viewMode === "week"
            ? gridRangeForWeek(visibleAnchor)
            : gridRangeForMonth(new Date(visibleAnchor.getFullYear(), visibleAnchor.getMonth(), 1));
        const list = await fetchRangeEvents({
          startDateTime: range.start.toISOString(),
          endDateTime: range.end.toISOString(),
          calendarIds: selectedGoogleCalendarIds,
          timeZone
        });
        if (cancelled) return;
        setGoogleEvents(list);
      } catch (loadError) {
        if (cancelled) return;
        setGoogleLoadError(
          loadError instanceof Error ? loadError.message : "Could not load Google calendar events."
        );
        setGoogleEvents([]);
      } finally {
        if (!cancelled) setGoogleLoading(false);
      }
    }

    void loadGoogleEvents();
    return () => {
      cancelled = true;
    };
  }, [viewMode, visibleAnchor, selectedGoogleCalendarIds, timeZone]);

  const selectedCalendarSummary = useMemo(() => {
    if (selectedGoogleCalendarIds.length === 0) return "No calendars selected";
    if (selectedGoogleCalendarIds.length === calendars.length) {
      return "All Google calendars";
    }
    if (selectedGoogleCalendarIds.length === 1) {
      const selected = calendars.find((calendar) => calendar.id === selectedGoogleCalendarIds[0]);
      return selected?.summary ?? "1 calendar selected";
    }
    return `${selectedGoogleCalendarIds.length} calendars selected`;
  }, [calendars, selectedGoogleCalendarIds]);

  const mergedEvents = useMemo(() => {
    const localDisplay = items.map(mapLocalEvent);
    const dedupeKeys = new Set(
      items
        .filter(canMergeByGoogleId)
        .map(
          (local) =>
            `${local.google_calendar_id ?? "primary"}::${local.google_calendar_event_id}::${local.start_time}`
        )
    );

    const googleDisplay = googleEvents
      .filter((event) => Boolean(event.start))
      .filter((event) => {
        const key = `${event.calendarId}::${event.id}::${event.start ?? ""}`;
        return !dedupeKeys.has(key);
      })
      .map(mapGoogleEvent);

    return [...localDisplay, ...googleDisplay];
  }, [items, googleEvents]);

  const dayEventMap = useMemo(() => {
    const map = new Map<string, DisplayEvent[]>();
    for (const item of mergedEvents) {
      const dayKey = toDayKey(new Date(item.start));
      const next = map.get(dayKey) ?? [];
      next.push(item);
      map.set(dayKey, next);
    }
    for (const [key, dayItems] of map) {
      dayItems.sort((a, b) => +new Date(a.start) - +new Date(b.start));
      map.set(key, dayItems);
    }
    return map;
  }, [mergedEvents]);

  const weekSegmentsByDay = useMemo(() => {
    const map = new Map<string, WeekSegment[]>();
    for (const day of weekDays) {
      const dayStart = startOfDay(day);
      const dayEnd = addDays(dayStart, 1);
      const segments: WeekSegment[] = [];

      for (const event of mergedEvents) {
        const eventStart = new Date(event.start);
        const eventEnd = new Date(event.end || event.start);
        if (Number.isNaN(eventStart.getTime()) || Number.isNaN(eventEnd.getTime())) continue;
        if (eventEnd <= dayStart || eventStart >= dayEnd) continue;

        const segmentStart = eventStart > dayStart ? eventStart : dayStart;
        const segmentEnd = eventEnd < dayEnd ? eventEnd : dayEnd;
        const startMin = minutesFromMidnight(segmentStart);
        const endMin = Math.max(startMin + 15, minutesFromMidnight(segmentEnd));
        const top = (startMin / 60) * HOUR_HEIGHT;
        const height = Math.max(MIN_EVENT_HEIGHT, ((endMin - startMin) / 60) * HOUR_HEIGHT);

        segments.push({ event, top, height });
      }

      segments.sort((a, b) => a.top - b.top);
      map.set(toDayKey(dayStart), segments);
    }

    return map;
  }, [weekDays, mergedEvents]);

  const selectedDayKey = toDayKey(selectedDay);
  const selectedDayEvents = dayEventMap.get(selectedDayKey) ?? [];
  const monthCells = buildMonthGrid(new Date(visibleAnchor.getFullYear(), visibleAnchor.getMonth(), 1));

  async function providerToken() {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.provider_token ?? null;
  }

  async function markComplete(id: string) {
    setError(null);
    const res = await fetch("/api/calendar-item/complete", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });

    if (!res.ok) {
      setError("Could not complete event.");
      return;
    }

    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, status: "completed", completed_at: new Date().toISOString() }
          : item
      )
    );
  }

  async function deleteItem(id: string) {
    setError(null);
    const deleteFromGoogle = window.confirm("Delete this event from Google Calendar too?");
    const token = deleteFromGoogle ? await providerToken() : null;

    const res = await fetch("/api/calendar-item", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        deleteFromGoogle,
        googleAccessToken: token
      })
    });

    if (!res.ok) {
      setError("Could not delete event.");
      return;
    }

    setItems((prev) => prev.filter((item) => item.id !== id));
  }

  async function runSyncRepair() {
    setRepairing(true);
    setError(null);
    setMessage(null);
    try {
      const response = await fetch("/api/calendar/repair", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not run sync repair.");
      }
      setMessage(`Sync repair completed. Recovered ${payload.recovered ?? 0} event(s).`);
      window.location.reload();
    } catch (repairError) {
      setError(repairError instanceof Error ? repairError.message : "Could not run sync repair.");
    } finally {
      setRepairing(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-slate-700">
            {selectedCalendarSummary}
          </span>
          <select
            value={timeZone}
            onChange={(event) => setTimeZone(event.target.value)}
            className="rounded-lg border border-border bg-white px-2.5 py-1.5 text-xs text-slate-700"
          >
            <option value={DEFAULT_TIMEZONE}>(GMT-05:00) Eastern Time (ET)</option>
          </select>
          <div className="inline-flex rounded-lg border border-border bg-white p-0.5">
            <button
              onClick={() => setViewMode("week")}
              className={`rounded-md px-2 py-1 text-xs ${
                viewMode === "week"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Week
            </button>
            <button
              onClick={() => setViewMode("month")}
              className={`rounded-md px-2 py-1 text-xs ${
                viewMode === "month"
                  ? "bg-indigo-600 text-white"
                  : "text-slate-700 hover:bg-slate-100"
              }`}
            >
              Month
            </button>
          </div>
        </div>

        <button
          onClick={() => void runSyncRepair()}
          disabled={repairing}
          className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 disabled:opacity-60"
        >
          {repairing ? "Repairing..." : "Repair sync"}
        </button>
      </div>

      {googleLoadError ? (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{googleLoadError}</p>
      ) : null}
      {googleLoading ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Syncing Google Calendar events...
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>
      ) : null}

      {viewMode === "week" ? (
        <article className="rounded-2xl border border-slate-800 bg-[#0b0d12] p-3 text-slate-100 shadow-card sm:p-4">
          <div className="mb-3 flex items-center justify-between">
            <button
              onClick={() => setVisibleAnchor((prev) => addDays(prev, -7))}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800"
              aria-label="Previous week"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-sm font-semibold text-slate-100">{weekRangeLabel(weekStart)}</h3>
            <button
              onClick={() => setVisibleAnchor((prev) => addDays(prev, 7))}
              className="rounded-lg border border-slate-700 p-1.5 text-slate-200 hover:bg-slate-800"
              aria-label="Next week"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))] gap-0">
            <div />
            {weekDays.map((day) => {
              const isToday = toDayKey(day) === toDayKey(now);
              const isSelected = toDayKey(day) === selectedDayKey;
              return (
                <button
                  key={toDayKey(day)}
                  onClick={() => setSelectedDay(startOfDay(day))}
                  className={`mb-2 rounded-lg py-2 text-center transition ${
                    isSelected
                      ? "bg-indigo-500/30 text-indigo-100"
                      : "text-slate-200 hover:bg-slate-800"
                  }`}
                >
                  <p className="text-[11px] font-semibold uppercase text-slate-300">
                    {day.toLocaleDateString("en-US", { weekday: "short" })}
                  </p>
                  <p
                    className={`mx-auto mt-1 flex h-8 w-8 items-center justify-center rounded-full text-lg ${
                      isToday ? "bg-indigo-300 text-slate-900" : "text-slate-100"
                    }`}
                  >
                    {day.getDate()}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="max-h-[680px] overflow-auto rounded-lg border border-slate-800">
            <div className="grid grid-cols-[60px_repeat(7,minmax(0,1fr))]">
              <div className="bg-[#0b0d12]">
                {Array.from({ length: 24 }, (_, hour) => (
                  <div
                    key={`hour-${hour}`}
                    className="border-b border-slate-800 pr-2 pt-1 text-right text-[10px] text-slate-400"
                    style={{ height: `${HOUR_HEIGHT}px` }}
                  >
                    {formatTimeLabel(hour)}
                  </div>
                ))}
              </div>

              {weekDays.map((day) => {
                const dayKey = toDayKey(day);
                const segments = weekSegmentsByDay.get(dayKey) ?? [];
                return (
                  <div key={dayKey} className="relative border-l border-slate-800 bg-[#0f1219]">
                    {Array.from({ length: 24 }, (_, hour) => (
                      <div
                        key={`${dayKey}-${hour}`}
                        className="border-b border-slate-800/90"
                        style={{ height: `${HOUR_HEIGHT}px` }}
                      />
                    ))}
                    {segments.map((segment) => (
                      <button
                        key={`${segment.event.key}-${segment.top}`}
                        onClick={() => setSelectedDay(startOfDay(day))}
                        className={`absolute left-1 right-1 overflow-hidden rounded-md border px-1.5 py-1 text-left text-[11px] shadow-sm ${eventCardClass(
                          segment.event
                        )}`}
                        style={{
                          top: `${segment.top}px`,
                          height: `${segment.height}px`
                        }}
                        title={segment.event.title}
                      >
                        <p className="truncate font-semibold">{segment.event.title}</p>
                        <p className="truncate opacity-85">
                          {formatEventTime(segment.event.start)} - {formatEventTime(segment.event.end)}
                        </p>
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </article>
      ) : (
        <article className="rounded-2xl border border-border bg-white p-3 shadow-card sm:p-4">
          <div className="mb-3 flex items-center justify-between">
            <button
              onClick={() =>
                setVisibleAnchor(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1)
                )
              }
              className="rounded-lg border border-border p-1.5 text-slate-700 hover:bg-slate-50"
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <h3 className="text-base font-semibold text-slate-900">
              {monthLabel(new Date(visibleAnchor.getFullYear(), visibleAnchor.getMonth(), 1))}
            </h3>
            <button
              onClick={() =>
                setVisibleAnchor(
                  (prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1)
                )
              }
              className="rounded-lg border border-border p-1.5 text-slate-700 hover:bg-slate-50"
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-2 grid grid-cols-7 gap-1 text-center text-xs text-slate-500">
            {weekdayLabels().map((label) => (
              <div key={label} className="py-1 font-medium">
                {label}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthCells.map((day) => {
              const inMonth = day.getMonth() === visibleAnchor.getMonth();
              const dayKey = toDayKey(day);
              const count = dayEventMap.get(dayKey)?.length ?? 0;
              const isSelected = dayKey === selectedDayKey;
              const isToday = dayKey === toDayKey(now);

              return (
                <button
                  key={dayKey}
                  onClick={() => setSelectedDay(startOfDay(day))}
                  className={`min-h-[86px] rounded-lg border p-1.5 text-left transition ${
                    isSelected
                      ? "border-indigo-300 bg-indigo-50"
                      : "border-slate-100 bg-slate-50/60 hover:border-indigo-200 hover:bg-indigo-50/60"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs ${
                        inMonth ? "text-slate-800" : "text-slate-400"
                      } ${isToday ? "font-semibold text-indigo-700" : ""}`}
                    >
                      {day.getDate()}
                    </span>
                    {count > 0 ? (
                      <span className="rounded-full bg-indigo-600 px-1.5 py-0.5 text-[10px] text-white">
                        {count}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-1 space-y-1">
                    {(dayEventMap.get(dayKey) ?? []).slice(0, 2).map((event) => (
                      <p
                        key={event.key}
                        className={`truncate rounded px-1 py-0.5 text-[10px] ${monthEventPillClass(event)}`}
                      >
                        {formatEventTime(event.start)} {event.title}
                      </p>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </article>
      )}

      <article className="rounded-2xl border border-border bg-white p-3 shadow-card sm:p-4">
        <h4 className="text-base font-semibold text-slate-900">
          {selectedDay.toLocaleDateString("en-US", {
            weekday: "long",
            month: "long",
            day: "numeric"
          })}
        </h4>

        {selectedDayEvents.length === 0 ? (
          <div className="mt-3">
            <EmptyState title="No events for this day" description="Create an event from dashboard quick add." />
          </div>
        ) : (
          <div className="mt-3 space-y-2">
            {selectedDayEvents.map((item) => (
              <article key={item.key} className="rounded-xl border border-border bg-white p-3">
                <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:gap-3">
                  <div>
                    <h5 className="font-medium text-slate-900">{item.title}</h5>
                    <p className="mt-1 text-sm text-slate-600">
                      {formatDateTime(item.start)} - {formatDateTime(item.end)}
                    </p>
                    {item.location ? (
                      <p className="mt-1 text-xs text-slate-500">Location: {item.location}</p>
                    ) : null}
                    {item.source === "google" ? (
                      <p className="mt-1 text-xs text-indigo-600">
                        Source: Google Calendar{item.calendarName ? ` (${item.calendarName})` : ""}
                      </p>
                    ) : (
                      <p className="mt-1 text-xs text-slate-500">
                        Reminder: {item.localItem?.reminder_minutes ?? 15} minutes before
                      </p>
                    )}
                  </div>
                  <div className="flex w-full gap-2 sm:w-auto">
                    {item.source === "local" && item.localItem ? (
                      <>
                        {item.localItem.status !== "completed" ? (
                          <button
                            onClick={() => void markComplete(item.localItem!.id)}
                            className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white sm:flex-none"
                          >
                            Complete
                          </button>
                        ) : (
                          <span className="flex-1 rounded-lg bg-green-100 px-3 py-1.5 text-center text-xs text-green-700 sm:flex-none">
                            Completed
                          </span>
                        )}
                        <button
                          onClick={() => void deleteItem(item.localItem!.id)}
                          className="flex-1 rounded-lg border border-border px-3 py-1.5 text-xs text-slate-600 sm:flex-none"
                        >
                          Delete
                        </button>
                      </>
                    ) : item.htmlLink ? (
                      <a
                        href={item.htmlLink}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700"
                      >
                        Open in Google Calendar
                      </a>
                    ) : (
                      <span className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs text-slate-600">
                        Google event
                      </span>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </article>
    </section>
  );
}
