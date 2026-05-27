"use client";

import { useEffect, useState } from "react";
import { MyCalendarsPanel } from "@/components/dashboard/MyCalendarsPanel";
import type { GoogleCalendarOption } from "@/lib/types";

const CALENDAR_SELECTION_STORAGE_KEY = "easynote_calendar_selected_ids";

export function CalendarCalendarsPanel() {
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCalendarIds, setSelectedCalendarIds] = useState<string[]>([]);

  function persistAndBroadcast(nextIds: string[]) {
    if (typeof window === "undefined") return;
    localStorage.setItem(CALENDAR_SELECTION_STORAGE_KEY, JSON.stringify(nextIds));
    window.dispatchEvent(
      new CustomEvent("easynote:calendar-selection-changed", {
        detail: { selectedCalendarIds: nextIds }
      })
    );
  }

  useEffect(() => {
    let cancelled = false;

    async function loadCalendars() {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        if (!cancelled) {
          setLoading(false);
          setError("offline");
        }
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/google/calendars");
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error ?? "Unable to load calendars.");
        }
        if (!cancelled) {
          const loadedCalendars = (payload.calendars ?? []) as GoogleCalendarOption[];
          setCalendars(loadedCalendars);
          const validIds = new Set(loadedCalendars.map((calendar) => calendar.id));
          const savedRaw = localStorage.getItem(CALENDAR_SELECTION_STORAGE_KEY);
          let saved: string[] = [];
          if (savedRaw) {
            try {
              const parsed = JSON.parse(savedRaw) as unknown;
              if (Array.isArray(parsed)) {
                saved = parsed.filter((value): value is string => typeof value === "string");
              }
            } catch {
              saved = [];
            }
          }
          const filteredSaved = saved.filter((id) => validIds.has(id));
          const nextSelectedIds =
            filteredSaved.length > 0 ? filteredSaved : loadedCalendars.map((calendar) => calendar.id);
          setSelectedCalendarIds(nextSelectedIds);
          persistAndBroadcast(nextSelectedIds);
        }
      } catch (calendarError) {
        if (!cancelled) {
          setError(calendarError instanceof Error ? calendarError.message : "Unable to load calendars.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadCalendars();

    return () => {
      cancelled = true;
    };
  }, []);

  function handleCalendarToggle(id: string) {
    setSelectedCalendarIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((value) => value !== id) : [...prev, id];
      persistAndBroadcast(next);
      return next;
    });
  }

  return (
    <MyCalendarsPanel
      calendars={calendars}
      loading={loading}
      error={error}
      selectionMode="multiple"
      selectedCalendarIds={selectedCalendarIds}
      onCalendarToggle={handleCalendarToggle}
    />
  );
}
