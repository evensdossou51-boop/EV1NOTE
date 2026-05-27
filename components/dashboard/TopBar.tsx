"use client";

import { useEffect, useMemo, useState } from "react";
import { Clock3, Search, Sun } from "lucide-react";

interface TopBarProps {
  displayName: string;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSearchSubmit: () => void;
  timeZone: string;
  summaryText?: string;
}

function formatClock(now: Date | null, timeZone: string) {
  if (!now) return "--:-- --";
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone
  }).format(now);
}

function formatDate(now: Date | null, timeZone: string) {
  if (!now) return "Loading...";
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone
  }).format(now);
}

function getGreeting(now: Date | null, timeZone: string) {
  if (!now) return "Good morning";
  const parts = new Intl.DateTimeFormat("en-US", {
    hour: "2-digit",
    hour12: false,
    timeZone
  }).formatToParts(now);
  const hour = Number.parseInt(parts.find((part) => part.type === "hour")?.value ?? "9", 10);
  if (hour <= 12) return "Good morning";
  if (hour <= 18) return "Good afternoon";
  return "Good evening";
}

function getTimeZoneCity(timeZone: string) {
  const city = timeZone.split("/").pop() ?? timeZone;
  return city.replaceAll("_", " ");
}

function getTimeZoneShortName(now: Date | null, timeZone: string) {
  if (!now) return getTimeZoneCity(timeZone);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    timeZoneName: "short"
  }).formatToParts(now);
  return parts.find((part) => part.type === "timeZoneName")?.value ?? getTimeZoneCity(timeZone);
}

export function TopBar({
  displayName,
  searchQuery,
  onSearchQueryChange,
  onSearchSubmit,
  timeZone,
  summaryText
}: TopBarProps) {
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const interval = window.setInterval(tick, 30000);
    return () => window.clearInterval(interval);
  }, []);

  const greeting = useMemo(() => getGreeting(now, timeZone), [now, timeZone]);
  const clockLabel = useMemo(() => formatClock(now, timeZone), [now, timeZone]);
  const dateLabel = useMemo(() => formatDate(now, timeZone), [now, timeZone]);
  const weatherLocation = useMemo(() => getTimeZoneCity(timeZone), [timeZone]);
  const timeZoneShortName = useMemo(
    () => getTimeZoneShortName(now, timeZone),
    [now, timeZone]
  );

  return (
    <header className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card sm:p-4">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(240px,1fr)_minmax(280px,420px)] xl:grid-cols-[minmax(260px,1fr)_minmax(260px,420px)_120px_minmax(190px,210px)] xl:items-center">
        <div className="flex min-w-0 items-center gap-3 sm:col-span-2 xl:col-span-1">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-amber-100 bg-amber-50">
            <Sun className="h-5 w-5 text-amber-500" />
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold leading-tight text-slate-900 sm:text-[26px]">
              {greeting}, {displayName}
            </h1>
            <p className="mt-1 text-sm leading-snug text-slate-500 sm:text-base">
              {summaryText ?? "Let's make today productive and meaningful."}
            </p>
          </div>
        </div>

        <div className="relative lg:col-span-1 xl:col-span-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchQuery}
            onChange={(event) => onSearchQueryChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onSearchSubmit();
            }}
            placeholder="Search notes, tasks, events..."
            className="h-11 w-full rounded-xl border border-indigo-100 bg-white pl-10 pr-12 text-sm text-slate-700 outline-none focus:border-indigo-300"
          />
          <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">
            Ctrl+K
          </span>
        </div>

        <div className="min-w-0 rounded-xl border border-indigo-100 bg-white px-3 py-3">
          <div className="flex items-center gap-2 text-amber-500">
            <Sun className="h-4 w-4 shrink-0" />
            <span className="text-lg font-semibold text-slate-900">26C</span>
          </div>
          <p className="truncate text-sm text-slate-500">Clear - {weatherLocation}</p>
        </div>

        <div className="min-w-0 rounded-xl border border-indigo-100 bg-white px-3 py-3">
          <div className="inline-flex min-w-0 items-center gap-2 text-slate-900">
            <Clock3 className="h-4 w-4 shrink-0 text-indigo-600" />
            <span className="whitespace-nowrap text-lg font-semibold">{clockLabel}</span>
          </div>
          <p className="truncate text-sm text-slate-500">
            {dateLabel} - {timeZoneShortName}
          </p>
        </div>
      </div>
    </header>
  );
}
