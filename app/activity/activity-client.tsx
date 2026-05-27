"use client";

import { useEffect, useState } from "react";
import { EmptyState } from "@/components/empty-state";

interface ActivityItem {
  id: string;
  type: string;
  title: string;
  subtitle: string;
  timestamp: string;
}

export function ActivityClient() {
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch("/api/activity");
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error ?? "Could not load activity.");
        }
        if (!cancelled) setItems((payload.items ?? []) as ActivityItem[]);
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error ? loadError.message : "Could not load activity."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Loading activity...
      </p>
    );
  }

  if (error) {
    return <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>;
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="No activity yet"
        description="Create notes, events, tasks, or reminders to populate this timeline."
      />
    );
  }

  return (
    <section className="space-y-3">
      {items.map((item) => (
        <article key={item.id} className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <p className="text-sm font-medium text-slate-900">{item.title}</p>
          <p className="mt-1 text-xs text-slate-600">{item.subtitle}</p>
          <p className="mt-1 text-xs text-slate-500">
            {new Date(item.timestamp).toLocaleString("en-US")}
          </p>
        </article>
      ))}
    </section>
  );
}
