"use client";

import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { TaskItemRow } from "@/lib/types";

type GoogleTaskItem = {
  id: string;
  title: string;
  notes?: string | null;
  due?: string | null;
  status?: "needsAction" | "completed" | string;
  completed?: string | null;
  taskListId: string;
  taskListTitle: string;
};

type DisplayTask = {
  key: string;
  title: string;
  notes: string | null;
  due: string | null;
  status: "needsAction" | "completed";
  source: "google" | "local";
  taskListTitle?: string;
};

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

function formatRange(start: Date) {
  const end = addDays(start, 6);
  const left = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const right = end.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  return `${left} - ${right}`;
}

function formatDue(iso: string | null) {
  if (!iso) return "No due time";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function TasksWeeklyClient({
  initialLocalTasks
}: {
  initialLocalTasks: TaskItemRow[];
}) {
  const [anchor, setAnchor] = useState(startOfWeekMonday(new Date()));
  const [googleTasks, setGoogleTasks] = useState<GoogleTaskItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, idx) => addDays(anchor, idx)),
    [anchor]
  );
  const startIso = useMemo(() => {
    const start = new Date(anchor);
    start.setHours(0, 0, 0, 0);
    return start.toISOString();
  }, [anchor]);
  const endIso = useMemo(() => {
    const end = addDays(anchor, 6);
    end.setHours(23, 59, 59, 999);
    return end.toISOString();
  }, [anchor]);

  useEffect(() => {
    let cancelled = false;

    async function loadGoogleTasks() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          weekStart: startIso,
          weekEnd: endIso
        });
        const response = await fetch(`/api/google/tasks/weekly?${params.toString()}`, {
          cache: "no-store"
        });
        const payload = (await response.json()) as {
          error?: string;
          tasks?: GoogleTaskItem[];
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Could not load Google Tasks.");
        }
        if (!cancelled) {
          setGoogleTasks(payload.tasks ?? []);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : "Could not load Google Tasks."
          );
          setGoogleTasks([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadGoogleTasks();
    return () => {
      cancelled = true;
    };
  }, [startIso, endIso]);

  const mergedTasks = useMemo(() => {
    const localAsDisplay = initialLocalTasks.map<DisplayTask>((task) => ({
      key: `local-${task.id}`,
      title: task.title,
      notes: task.notes ?? null,
      due: task.due_at ?? null,
      status: task.status === "completed" ? "completed" : "needsAction",
      source: "local"
    }));

    const localGoogleIds = new Set(
      initialLocalTasks.map((task) => task.google_task_id).filter(Boolean)
    );

    const googleAsDisplay = googleTasks
      .filter((task) => !localGoogleIds.has(task.id))
      .map<DisplayTask>((task) => ({
        key: `google-${task.taskListId}-${task.id}`,
        title: task.title,
        notes: task.notes ?? null,
        due: task.due ?? null,
        status: task.status === "completed" ? "completed" : "needsAction",
        source: "google",
        taskListTitle: task.taskListTitle
      }));

    return [...localAsDisplay, ...googleAsDisplay].sort((a, b) => {
      const aTime = a.due ? +new Date(a.due) : Number.MAX_SAFE_INTEGER;
      const bTime = b.due ? +new Date(b.due) : Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    });
  }, [initialLocalTasks, googleTasks]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, DisplayTask[]>();
    for (const day of weekDays) {
      map.set(toDayKey(day), []);
    }
    map.set("unscheduled", []);

    for (const task of mergedTasks) {
      if (!task.due) {
        map.get("unscheduled")?.push(task);
        continue;
      }
      const key = toDayKey(new Date(task.due));
      if (map.has(key)) {
        map.get(key)?.push(task);
      } else {
        map.get("unscheduled")?.push(task);
      }
    }

    return map;
  }, [mergedTasks, weekDays]);

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between rounded-xl border border-border bg-white p-3">
        <button
          onClick={() => setAnchor((prev) => addDays(prev, -7))}
          className="rounded-lg border border-border p-1.5 text-slate-700 hover:bg-slate-50"
          aria-label="Previous week"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <h3 className="text-sm font-semibold text-slate-900">{formatRange(anchor)}</h3>
        <button
          onClick={() => setAnchor((prev) => addDays(prev, 7))}
          className="rounded-lg border border-border p-1.5 text-slate-700 hover:bg-slate-50"
          aria-label="Next week"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {error ? <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">{error}</p> : null}
      {loading ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
          Loading Google Tasks for this week...
        </p>
      ) : null}

      <div className="grid gap-3 xl:grid-cols-4">
        {weekDays.map((day) => {
          const dayKey = toDayKey(day);
          const items = tasksByDay.get(dayKey) ?? [];
          return (
            <article key={dayKey} className="rounded-2xl border border-border bg-white p-3 shadow-card">
              <h4 className="text-sm font-semibold text-slate-900">
                {day.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })}
              </h4>
              <div className="mt-2 space-y-2">
                {items.length === 0 ? (
                  <p className="rounded-lg bg-slate-50 px-2 py-1.5 text-xs text-slate-500">No tasks</p>
                ) : (
                  items.map((task) => (
                    <div key={task.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-900">{task.title}</p>
                        <span
                          className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                            task.status === "completed"
                              ? "bg-green-100 text-green-700"
                              : "bg-indigo-100 text-indigo-700"
                          }`}
                        >
                          {task.status === "completed" ? "Done" : "Open"}
                        </span>
                      </div>
                      {task.notes ? <p className="mt-1 text-[11px] text-slate-600">{task.notes}</p> : null}
                      <p className="mt-1 text-[10px] text-slate-500">{formatDue(task.due)}</p>
                      <p className="mt-1 text-[10px] text-slate-500">
                        {task.source === "google"
                          ? `Google Tasks${task.taskListTitle ? ` • ${task.taskListTitle}` : ""}`
                          : "EasyNote task"}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </article>
          );
        })}

        <article className="rounded-2xl border border-border bg-white p-3 shadow-card">
          <h4 className="text-sm font-semibold text-slate-900">No due date</h4>
          <div className="mt-2 space-y-2">
            {(tasksByDay.get("unscheduled") ?? []).length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-2 py-1.5 text-xs text-slate-500">No unscheduled tasks</p>
            ) : (
              (tasksByDay.get("unscheduled") ?? []).map((task) => (
                <div key={task.key} className="rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-slate-900">{task.title}</p>
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                        task.status === "completed"
                          ? "bg-green-100 text-green-700"
                          : "bg-indigo-100 text-indigo-700"
                      }`}
                    >
                      {task.status === "completed" ? "Done" : "Open"}
                    </span>
                  </div>
                  {task.notes ? <p className="mt-1 text-[11px] text-slate-600">{task.notes}</p> : null}
                  <p className="mt-1 text-[10px] text-slate-500">
                    {task.source === "google"
                      ? `Google Tasks${task.taskListTitle ? ` • ${task.taskListTitle}` : ""}`
                      : "EasyNote task"}
                  </p>
                </div>
              ))
            )}
          </div>
        </article>
      </div>
    </section>
  );
}

