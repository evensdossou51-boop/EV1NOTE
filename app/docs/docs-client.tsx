"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";

type GoogleDocItem = {
  id: string;
  name: string;
  webViewLink: string | null;
  thumbnailLink: string | null;
  iconLink: string | null;
  modifiedTime: string | null;
  owner: string | null;
};

type DocsPayload = {
  ok?: boolean;
  error?: string | null;
  data?: {
    docs?: GoogleDocItem[];
  };
};

function formatDate(value: string | null) {
  if (!value) return "Unknown date";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function initials(name: string) {
  const parts = name.split(" ").filter(Boolean);
  return (parts[0]?.[0] ?? "D") + (parts[1]?.[0] ?? "");
}

export function DocsClient() {
  const [items, setItems] = useState<GoogleDocItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  async function loadDocs() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/google/docs", {
        method: "GET",
        cache: "no-store"
      });
      const payload = (await response.json()) as DocsPayload;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Could not load Google Docs.");
      }
      setItems(payload.data?.docs ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Google Docs.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadDocs();
  }, []);

  const visibleItems = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return items;
    return items.filter((item) => {
      return (
        item.name.toLowerCase().includes(normalized) ||
        (item.owner ?? "").toLowerCase().includes(normalized)
      );
    });
  }, [items, query]);

  return (
    <section className="space-y-3">
      <div className="rounded-2xl border border-border bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Synced Google Docs</h3>
            <p className="mt-1 text-xs text-slate-600">
              {items.length} document{items.length === 1 ? "" : "s"} loaded
            </p>
          </div>
          <button
            onClick={() => void loadDocs()}
            disabled={loading}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700 disabled:opacity-60"
          >
            {loading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="mt-3">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search docs..."
            className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
          />
        </div>
      </div>

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

      {loading ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Loading synced docs...
        </p>
      ) : visibleItems.length === 0 ? (
        <EmptyState
          title="No Google Docs found"
          description="Reconnect Google and make sure Docs permissions are granted."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {visibleItems.map((item) => (
            <article key={item.id} className="overflow-hidden rounded-2xl border border-border bg-white shadow-card">
              <div className="aspect-[4/3] border-b border-slate-100 bg-slate-50">
                {item.thumbnailLink ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.thumbnailLink}
                    alt={item.name}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center bg-indigo-50 text-indigo-700">
                    <span className="rounded-xl bg-white px-3 py-2 text-sm font-semibold shadow-sm">
                      {initials(item.name)}
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2 p-3">
                <h4 className="line-clamp-2 text-sm font-semibold text-slate-900">{item.name}</h4>
                <p className="text-xs text-slate-500">Owner: {item.owner ?? "Unknown"}</p>
                <p className="text-xs text-slate-500">Updated: {formatDate(item.modifiedTime)}</p>
                <div className="flex items-center justify-between pt-1">
                  {item.iconLink ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.iconLink} alt="Doc icon" className="h-4 w-4" />
                  ) : (
                    <span className="text-xs text-slate-400">Doc</span>
                  )}
                  {item.webViewLink ? (
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-indigo-600 px-2.5 py-1 text-xs font-medium text-white"
                    >
                      Open
                    </a>
                  ) : null}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
