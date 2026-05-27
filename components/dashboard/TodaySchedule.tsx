 "use client";

import { useEffect, useMemo, useState } from "react";
import { formatDateTime } from "@/lib/date";

interface ScheduleItem {
  id: string;
  title: string;
  start: string;
  end?: string;
  location?: string | null;
  status?: "pending" | "completed";
  localEventId?: string | null;
}

interface TodayScheduleProps {
  events: ScheduleItem[];
  onAddEvent: () => void;
  onMarkDone: (id: string) => void;
  className?: string;
}

export function TodaySchedule({
  events,
  onAddEvent,
  onMarkDone,
  className
}: TodayScheduleProps) {
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const tick = () => setNowMs(Date.now());
    tick();
    const interval = window.setInterval(tick, 60000);
    return () => window.clearInterval(interval);
  }, []);

  const orderedEvents = useMemo(() => {
    if (nowMs === null) return events;

    const now = nowMs;
    const upcoming: ScheduleItem[] = [];

    for (const event of events) {
      if (event.status === "completed") continue;
      const start = new Date(event.start).getTime();

      if (!Number.isFinite(start)) {
        continue;
      }
      if (start >= now) {
        upcoming.push(event);
      }
    }

    upcoming.sort((a, b) => +new Date(a.start) - +new Date(b.start));
    return upcoming;
  }, [events, nowMs]);

  return (
    <section
      className={`flex h-full min-h-0 flex-col rounded-2xl border border-indigo-100 bg-white p-4 shadow-card ${className ?? ""}`}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Today&apos;s Schedule</h3>
        <a href="/calendar" className="text-sm font-medium text-indigo-700">
          View Calendar
        </a>
      </div>
      <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
        {orderedEvents.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
            No upcoming events.
          </p>
        ) : (
          orderedEvents.slice(0, 6).map((event) => (
            <article key={event.id} className="rounded-xl border border-indigo-100 p-3">
              <p className="text-sm font-medium text-slate-900">{event.title}</p>
              <p className="mt-1 text-xs font-medium text-indigo-600">{formatDateTime(event.start)}</p>
              <p className="mt-1 text-xs text-slate-500">{event.location ?? "Google Meet"}</p>
              {event.localEventId ? (
                <button
                  onClick={() => onMarkDone(event.localEventId as string)}
                  className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs font-medium text-indigo-700"
                >
                  Mark done
                </button>
              ) : null}
            </article>
          ))
        )}
      </div>
      <button
        onClick={onAddEvent}
        className="mt-3 w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700"
      >
        + Add new event
      </button>
    </section>
  );
}
