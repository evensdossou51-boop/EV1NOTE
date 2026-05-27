"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";

type GoogleSheetItem = {
  id: string;
  name: string;
  webViewLink: string | null;
  thumbnailLink: string | null;
  iconLink: string | null;
  modifiedTime: string | null;
  owner: string | null;
};

type SheetsPayload = {
  ok?: boolean;
  error?: string | null;
  data?: {
    sheets?: GoogleSheetItem[];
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
  return (parts[0]?.[0] ?? "S") + (parts[1]?.[0] ?? "");
}

export function SheetsClient() {
  const [items, setItems] = useState<GoogleSheetItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  async function loadSheets() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/google/sheets", {
        method: "GET",
        cache: "no-store"
      });
      const payload = (await response.json()) as SheetsPayload;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Could not load Google Sheets.");
      }
      setItems(payload.data?.sheets ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Google Sheets.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadSheets();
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
            <h3 className="text-sm font-semibold text-slate-900">Synced Google Sheets</h3>
            <p className="mt-1 text-xs text-slate-600">
              {items.length} sheet{items.length === 1 ? "" : "s"} loaded
            </p>
          </div>
          <button
            onClick={() => void loadSheets()}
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
            placeholder="Search sheets..."
            className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
          />
        </div>
      </div>

      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

      {loading ? (
        <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Loading synced sheets...
        </p>
      ) : visibleItems.length === 0 ? (
        <EmptyState
          title="No Google Sheets found"
          description="Reconnect Google and make sure Sheets permissions are granted."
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
                  <div className="flex h-full items-center justify-center bg-emerald-50 text-emerald-700">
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
                    <img src={item.iconLink} alt="Sheet icon" className="h-4 w-4" />
                  ) : (
                    <span className="text-xs text-slate-400">Sheet</span>
                  )}
                  {item.webViewLink ? (
                    <a
                      href={item.webViewLink}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white"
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
