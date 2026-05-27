"use client";

import { useState } from "react";
import { EmptyState } from "@/components/empty-state";
import type { NoteRow } from "@/lib/types";

export function NotesClient({ initialNotes }: { initialNotes: NoteRow[] }) {
  const [notes, setNotes] = useState(initialNotes);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);

  async function handleDelete(id: string) {
    setError(null);
    setMessage(null);
    const response = await fetch("/api/note", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });

    if (!response.ok) {
      setError("Could not delete note.");
      return;
    }

    setNotes((prev) => prev.filter((note) => note.id !== id));
  }

  async function handleSendAlert(id: string) {
    setError(null);
    setMessage(null);
    setSendingId(id);
    try {
      const response = await fetch("/api/note/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });

      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not send note alert.");
      }

      setMessage("Note alert sent.");
    } catch (notifyError) {
      setError(
        notifyError instanceof Error
          ? notifyError.message
          : "Could not send note alert."
      );
    } finally {
      setSendingId(null);
    }
  }

  return (
    <section className="space-y-2.5 sm:space-y-3">
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : null}
      {message ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          {message}
        </p>
      ) : null}
      {notes.length === 0 ? (
        <EmptyState
          title="No notes available"
          description="Try: Note: Ask accountant about Stripe fees"
        />
      ) : (
        notes.map((note) => (
          <article
            key={note.id}
            className="rounded-2xl border border-border bg-white p-3 shadow-card sm:p-4"
          >
            <div className="flex flex-col items-start justify-between gap-2.5 sm:flex-row sm:gap-3">
              <div>
                <h3 className="font-medium text-slate-900">{note.title}</h3>
                <p className="mt-1 text-sm text-slate-600">{note.content}</p>
              </div>
              <div className="flex w-full gap-2 sm:w-auto">
                <button
                  onClick={() => handleSendAlert(note.id)}
                  disabled={sendingId === note.id}
                  className="flex-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs text-white disabled:opacity-60 sm:flex-none"
                >
                  {sendingId === note.id ? "Sending..." : "Send Alert"}
                </button>
                <button
                  onClick={() => handleDelete(note.id)}
                  className="flex-1 rounded-lg border border-border px-3 py-1.5 text-xs text-slate-600 sm:flex-none"
                >
                  Delete
                </button>
              </div>
            </div>
          </article>
        ))
      )}
    </section>
  );
}
