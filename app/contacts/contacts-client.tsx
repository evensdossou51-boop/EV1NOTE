"use client";

import { FormEvent, useEffect, useState } from "react";
import type { UserContactRow } from "@/lib/types";
import { EmptyState } from "@/components/empty-state";

interface ContactsClientProps {
  initialContacts: UserContactRow[];
}

type GoogleContactItem = {
  id: string;
  displayName: string;
  email: string | null;
  phone: string | null;
};

type GoogleContactsPayload = {
  ok?: boolean;
  error?: string | null;
  data?: {
    contacts?: GoogleContactItem[];
  };
};

export function ContactsClient({ initialContacts }: ContactsClientProps) {
  const [contacts, setContacts] = useState<UserContactRow[]>(initialContacts);
  const [googleContacts, setGoogleContacts] = useState<GoogleContactItem[]>([]);
  const [googleContactsLoading, setGoogleContactsLoading] = useState(false);
  const [googleContactsError, setGoogleContactsError] = useState<string | null>(null);
  const [googleQuery, setGoogleQuery] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [aliases, setAliases] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function loadGoogleContacts() {
    setGoogleContactsLoading(true);
    setGoogleContactsError(null);
    try {
      const response = await fetch("/api/google/contacts", {
        method: "GET",
        cache: "no-store"
      });
      const payload = (await response.json()) as GoogleContactsPayload;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Could not load Google Contacts.");
      }
      setGoogleContacts(payload.data?.contacts ?? []);
    } catch (loadError) {
      setGoogleContactsError(
        loadError instanceof Error ? loadError.message : "Could not load Google Contacts."
      );
    } finally {
      setGoogleContactsLoading(false);
    }
  }

  const filteredGoogleContacts = googleContacts.filter((contact) => {
    const query = googleQuery.trim().toLowerCase();
    if (!query) return true;
    return (
      contact.displayName.toLowerCase().includes(query) ||
      (contact.email ?? "").toLowerCase().includes(query) ||
      (contact.phone ?? "").toLowerCase().includes(query)
    );
  });

  useEffect(() => {
    void loadGoogleContacts();
  }, []);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setSaving(true);
    try {
      const response = await fetch("/api/contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          display_name: displayName,
          whatsapp_number: whatsappNumber || null,
          aliases: aliases
            .split(",")
            .map((value) => value.trim())
            .filter(Boolean)
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not add contact.");
      }

      const next = payload.contact as UserContactRow;
      setContacts((prev) =>
        [next, ...prev].sort((a, b) => a.display_name.localeCompare(b.display_name))
      );
      setDisplayName("");
      setWhatsappNumber("");
      setAliases("");
      setMessage("Contact saved.");
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : "Could not add contact.");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setMessage(null);
    setDeletingId(id);
    try {
      const response = await fetch(`/api/contacts/${id}`, { method: "DELETE" });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not delete contact.");
      }
      setContacts((prev) => prev.filter((contact) => contact.id !== id));
      setMessage("Contact removed.");
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Could not delete contact.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Google Contacts</h2>
            <p className="mt-1 text-xs text-slate-600">
              Pulled directly from your connected Google account.
            </p>
          </div>
          <button
            onClick={() => void loadGoogleContacts()}
            disabled={googleContactsLoading}
            className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700 disabled:opacity-60"
          >
            {googleContactsLoading ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        <div className="mt-3">
          <input
            value={googleQuery}
            onChange={(event) => setGoogleQuery(event.target.value)}
            placeholder="Search Google contacts..."
            className="w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
          />
        </div>

        {googleContactsError ? (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">
            {googleContactsError}
          </p>
        ) : null}

        {googleContactsLoading ? (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Loading Google contacts...
          </p>
        ) : filteredGoogleContacts.length === 0 ? (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            No Google contacts found.
          </p>
        ) : (
          <div className="mt-3 max-h-80 space-y-2 overflow-y-auto pr-1">
            {filteredGoogleContacts.map((contact) => (
              <article
                key={contact.id}
                className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
              >
                <p className="text-sm font-medium text-slate-900">{contact.displayName}</p>
                <p className="text-xs text-slate-600">
                  {contact.email ?? "No email"} | {contact.phone ?? "No phone"}
                </p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
        <h2 className="text-sm font-semibold text-slate-900">Add contact for @mentions</h2>
        <p className="mt-1 text-xs text-slate-600">
          Example: use <span className="font-medium">@Sarah</span> in notes, tasks, or events.
        </p>
        <form onSubmit={handleCreate} className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-slate-700">
            Full name
            <input
              value={displayName}
              onChange={(event) => setDisplayName(event.target.value)}
              required
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
              placeholder="Sarah Johnson"
            />
          </label>
          <label className="text-xs text-slate-700">
            WhatsApp number
            <input
              value={whatsappNumber}
              onChange={(event) => setWhatsappNumber(event.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
              placeholder="+15557654321"
            />
          </label>
          <label className="text-xs text-slate-700">
            Aliases (comma-separated)
            <input
              value={aliases}
              onChange={(event) => setAliases(event.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm outline-none focus:border-indigo-300"
              placeholder="Sarah, Ops Sarah"
            />
          </label>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
            >
              {saving ? "Saving..." : "Save contact"}
            </button>
          </div>
        </form>
        {error ? (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-600">{error}</p>
        ) : null}
        {message ? (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700">
            {message}
          </p>
        ) : null}
      </section>

      <section className="space-y-2">
        {contacts.length === 0 ? (
          <EmptyState
            title="No contacts yet"
            description="Add contacts to use @mentions and route reminders to WhatsApp."
          />
        ) : (
          contacts.map((contact) => (
            <article
              key={contact.id}
              className="rounded-2xl border border-border bg-white p-4 shadow-card"
            >
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{contact.display_name}</h3>
                  <p className="text-xs text-slate-600">
                    WhatsApp: {contact.whatsapp_number ?? "not set"}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Aliases: {contact.aliases?.join(", ") || "none"}
                  </p>
                </div>
                <button
                  onClick={() => void handleDelete(contact.id)}
                  disabled={deletingId === contact.id}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-600 disabled:opacity-60"
                >
                  {deletingId === contact.id ? "Removing..." : "Delete"}
                </button>
              </div>
            </article>
          ))
        )}
      </section>
    </div>
  );
}
