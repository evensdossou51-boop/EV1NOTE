"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { EmptyState } from "@/components/empty-state";

interface SearchResultBundle {
  notes: Array<{ id: string; title: string; content: string; created_at: string }>;
  events: Array<{
    id: string;
    title: string;
    description: string | null;
    start_time: string;
    created_at: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    notes: string | null;
    due_at: string | null;
    created_at: string;
  }>;
  notifications: Array<{
    id: string;
    display_name: string | null;
    phone_number: string;
    message_text: string;
    channel: "whatsapp";
    delivery_status: string;
    created_at: string;
  }>;
}

export function SearchClient() {
  const params = useSearchParams();
  const q = (params.get("q") ?? "").trim();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [results, setResults] = useState<SearchResultBundle>({
    notes: [],
    events: [],
    tasks: [],
    notifications: []
  });

  useEffect(() => {
    let cancelled = false;
    if (!q) {
      setResults({ notes: [], events: [], tasks: [], notifications: [] });
      return;
    }

    async function runSearch() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const payload = await response.json();
        if (!response.ok) {
          throw new Error(payload.error ?? "Search failed.");
        }
        if (!cancelled) {
          setResults(payload as SearchResultBundle);
        }
      } catch (searchError) {
        if (!cancelled) {
          setError(searchError instanceof Error ? searchError.message : "Search failed.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void runSearch();
    return () => {
      cancelled = true;
    };
  }, [q]);

  const totalCount = useMemo(
    () =>
      results.notes.length +
      results.events.length +
      results.tasks.length +
      results.notifications.length,
    [results]
  );

  if (!q) {
    return (
      <EmptyState
        title="Search your workspace"
        description="Use the top bar search to find notes, tasks, events, and notifications."
      />
    );
  }

  return (
    <section className="space-y-3">
      <p className="text-sm text-slate-600">
        Search: <span className="font-medium text-slate-900">{q}</span>
      </p>

      {loading ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Searching...</p>
      ) : null}

      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : null}

      {!loading && !error && totalCount === 0 ? (
        <EmptyState title="No results found" description="Try a different keyword." />
      ) : null}

      {results.notes.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Notes</h3>
          {results.notes.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-white p-3 shadow-card">
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs text-slate-600">{item.content}</p>
            </article>
          ))}
        </div>
      ) : null}

      {results.events.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Events</h3>
          {results.events.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-white p-3 shadow-card">
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs text-slate-600">{item.description ?? "No description"}</p>
              <p className="mt-1 text-xs text-indigo-600">
                {new Date(item.start_time).toLocaleString("en-US")}
              </p>
            </article>
          ))}
        </div>
      ) : null}

      {results.tasks.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Tasks</h3>
          {results.tasks.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-white p-3 shadow-card">
              <p className="text-sm font-medium text-slate-900">{item.title}</p>
              <p className="mt-1 text-xs text-slate-600">{item.notes ?? "No notes"}</p>
              {item.due_at ? (
                <p className="mt-1 text-xs text-indigo-600">
                  Due {new Date(item.due_at).toLocaleString("en-US")}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      ) : null}

      {results.notifications.length > 0 ? (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-slate-900">Notifications</h3>
          {results.notifications.map((item) => (
            <article key={item.id} className="rounded-2xl border border-border bg-white p-3 shadow-card">
              <p className="text-sm font-medium text-slate-900">
                {(item.display_name ?? item.phone_number) + " - " + item.channel.toUpperCase()}
              </p>
              <p className="mt-1 text-xs text-slate-600">{item.message_text}</p>
              <p className="mt-1 text-xs text-slate-500">{item.delivery_status}</p>
            </article>
          ))}
        </div>
      ) : null}
    </section>
  );
}
