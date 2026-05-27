"use client";

import { useState } from "react";
import { formatDateTime } from "@/lib/date";
import { EmptyState } from "@/components/empty-state";
import type { CalendarItemRow, ItemRecipientRow } from "@/lib/types";

function statusTone(status: string | null) {
  if (status === "delivered") return "bg-green-100 text-green-700";
  if (status === "failed" || status === "undelivered") return "bg-red-100 text-red-700";
  return "bg-slate-100 text-slate-700";
}

interface RemindersClientProps {
  calendarItems: CalendarItemRow[];
  recipientItems: ItemRecipientRow[];
}

export function RemindersClient({ calendarItems, recipientItems }: RemindersClientProps) {
  const [items, setItems] = useState(calendarItems);
  const [recipients, setRecipients] = useState(recipientItems);
  const [error, setError] = useState<string | null>(null);
  const [resending, setResending] = useState<string | null>(null);

  async function queueResend(kind: "calendar_item" | "recipient", id: string) {
    setError(null);
    setResending(`${kind}:${id}`);
    try {
      const response = await fetch("/api/reminders/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kind, id })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not queue resend.");
      }

      if (kind === "calendar_item") {
        setItems((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  reminder_status: "pending",
                  reminder_error: null,
                  reminder_next_retry_at: new Date().toISOString()
                }
              : item
          )
        );
      } else {
        setRecipients((prev) =>
          prev.map((item) =>
            item.id === id
              ? {
                  ...item,
                  delivery_status: "pending",
                  delivery_error: null,
                  next_retry_at: new Date().toISOString()
                }
              : item
          )
        );
      }
    } catch (resendError) {
      setError(resendError instanceof Error ? resendError.message : "Could not queue resend.");
    } finally {
      setResending(null);
    }
  }

  return (
    <section className="space-y-3">
      {error ? <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p> : null}

      {items.length === 0 && recipients.length === 0 ? (
        <EmptyState
          title="No reminder history yet"
          description="Create a WhatsApp reminder to track delivery and retries."
        />
      ) : null}

      {items.map((item) => (
        <article key={`calendar-${item.id}`} className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-slate-900">{item.title}</h3>
            <span className={`rounded-full px-2 py-1 text-xs ${statusTone(item.reminder_status)}`}>
              {item.reminder_status ?? "pending"}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {(item.reminder_channel ?? "google").toUpperCase()} • Attempts: {item.reminder_attempt_count ?? 0}
          </p>
          <p className="mt-1 text-xs text-slate-500">Event starts: {formatDateTime(item.start_time)}</p>
          {item.reminder_error ? <p className="mt-1 text-xs text-red-600">{item.reminder_error}</p> : null}
          {(item.reminder_status === "failed" || item.reminder_status === "undelivered") ? (
            <button
              onClick={() => void queueResend("calendar_item", item.id)}
              disabled={resending === `calendar_item:${item.id}`}
              className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 disabled:opacity-60"
            >
              {resending === `calendar_item:${item.id}` ? "Queuing..." : "Resend"}
            </button>
          ) : null}
        </article>
      ))}

      {recipients.map((item) => (
        <article key={`recipient-${item.id}`} className="rounded-2xl border border-border bg-white p-4 shadow-card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-medium text-slate-900">
              Recipient: {item.display_name ?? item.phone_number}
            </h3>
            <span className={`rounded-full px-2 py-1 text-xs ${statusTone(item.delivery_status)}`}>
              {item.delivery_status}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {item.channel.toUpperCase()} • {item.source_type} • Attempts: {item.attempt_count}
          </p>
          <p className="mt-1 text-xs text-slate-500">Due: {formatDateTime(item.reminder_due_at)}</p>
          {item.delivery_error ? <p className="mt-1 text-xs text-red-600">{item.delivery_error}</p> : null}
          {(item.delivery_status === "failed" || item.delivery_status === "undelivered") ? (
            <button
              onClick={() => void queueResend("recipient", item.id)}
              disabled={resending === `recipient:${item.id}`}
              className="mt-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-medium text-indigo-700 disabled:opacity-60"
            >
              {resending === `recipient:${item.id}` ? "Queuing..." : "Resend"}
            </button>
          ) : null}
        </article>
      ))}
    </section>
  );
}
