"use client";

import { useEffect, useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { Minimize2, X, PencilLine } from "lucide-react";

type GmailPreviewItem = {
  id: string;
  from: string | null;
  to?: string | null;
  subject: string;
  date: string | null;
  receivedAt?: number;
  snippet: string;
};

type SenderGroup = {
  senderKey: string;
  senderLabel: string;
  count: number;
  latestDate: string | null;
  latestSubject: string;
  latestSnippet: string;
  items: GmailPreviewItem[];
};

type GmailPayload = {
  ok?: boolean;
  error?: string | null;
  data?: {
    messages?: GmailPreviewItem[];
    status?: string;
    message?: string;
  };
};

function formatDateLabel(value: string | null) {
  if (!value) return "";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

function parseSenderKey(from: string | null) {
  if (!from) return "unknown";
  const emailMatch = from.match(/<([^>]+)>/);
  const raw = (emailMatch?.[1] ?? from).trim().toLowerCase();
  return raw || "unknown";
}

function buildSenderGroups(messages: GmailPreviewItem[]) {
  const sortedMessages = [...messages].sort(
    (a, b) => (b.receivedAt ?? 0) - (a.receivedAt ?? 0)
  );
  const groups = new Map<string, SenderGroup>();

  for (const message of sortedMessages) {
    const senderKey = parseSenderKey(message.from);
    const senderLabel = message.from?.trim() || "Unknown sender";
    const existing = groups.get(senderKey);
    if (!existing) {
      groups.set(senderKey, {
        senderKey,
        senderLabel,
        count: 1,
        latestDate: message.date,
        latestSubject: message.subject,
        latestSnippet: message.snippet,
        items: [message]
      });
      continue;
    }

    existing.count += 1;
    existing.items.push(message);
  }

  return Array.from(groups.values())
    .map((group) => {
      const sortedItems = [...group.items].sort(
        (a, b) => (b.receivedAt ?? 0) - (a.receivedAt ?? 0)
      );
      return {
        ...group,
        items: sortedItems,
        latestDate: sortedItems[0]?.date ?? group.latestDate,
        latestSubject: sortedItems[0]?.subject ?? group.latestSubject,
        latestSnippet: sortedItems[0]?.snippet ?? group.latestSnippet
      };
    })
    .sort((a, b) => {
      const aTop = a.items[0]?.receivedAt ?? 0;
      const bTop = b.items[0]?.receivedAt ?? 0;
      return bTop - aTop;
    });
}

export function GmailClient() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [messages, setMessages] = useState<GmailPreviewItem[]>([]);
  const [mailboxSearch, setMailboxSearch] = useState("");
  const [selectedSenderKey, setSelectedSenderKey] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const [to, setTo] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendMessage, setSendMessage] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [composeMinimized, setComposeMinimized] = useState(false);
  const [cc, setCc] = useState("");
  const [bcc, setBcc] = useState("");

  const senderGroups = useMemo(() => buildSenderGroups(messages), [messages]);
  const visibleSenderGroups = useMemo(() => {
    const query = mailboxSearch.trim().toLowerCase();
    if (!query) return senderGroups;
    return senderGroups.filter((group) => {
      if (group.senderLabel.toLowerCase().includes(query)) return true;
      return group.items.some((item) => {
        const subjectMatch = item.subject.toLowerCase().includes(query);
        const snippetMatch = item.snippet.toLowerCase().includes(query);
        const fromMatch = (item.from ?? "").toLowerCase().includes(query);
        return subjectMatch || snippetMatch || fromMatch;
      });
    });
  }, [mailboxSearch, senderGroups]);
  const selectedSenderGroup = useMemo(
    () =>
      visibleSenderGroups.find((group) => group.senderKey === selectedSenderKey) ??
      visibleSenderGroups[0] ??
      null,
    [visibleSenderGroups, selectedSenderKey]
  );

  const selectedMessage = useMemo(
    () =>
      selectedSenderGroup?.items.find((item) => item.id === selectedId) ??
      selectedSenderGroup?.items[0] ??
      null,
    [selectedId, selectedSenderGroup]
  );

  async function loadMessages() {
    setLoading(true);
    setError(null);
    try {
      const response = await fetch("/api/google/gmail", {
        method: "GET",
        cache: "no-store"
      });
      const payload = (await response.json()) as GmailPayload;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Could not load Gmail.");
      }
      const nextMessages = (payload.data?.messages ?? []) as GmailPreviewItem[];
      const groups = buildSenderGroups(nextMessages);
      const nextSenderKey =
        selectedSenderKey && groups.some((group) => group.senderKey === selectedSenderKey)
          ? selectedSenderKey
          : groups[0]?.senderKey ?? null;
      const senderItems = groups.find((group) => group.senderKey === nextSenderKey)?.items ?? [];
      const nextSelectedId =
        selectedId && senderItems.some((item) => item.id === selectedId)
          ? selectedId
          : senderItems[0]?.id ?? null;

      setMessages(nextMessages);
      setSelectedSenderKey(nextSenderKey);
      setSelectedId(nextSelectedId);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load Gmail.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMessages();
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void loadMessages();
    }, 20000);
    return () => window.clearInterval(interval);
  }, []);

  async function sendEmail() {
    setSendError(null);
    setSendMessage(null);

    if (!to.trim() || !subject.trim() || !body.trim()) {
      setSendError("To, subject, and message are required.");
      return;
    }

    setSending(true);
    try {
      const response = await fetch("/api/google/gmail", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: to.trim(),
          cc: cc.trim() || null,
          bcc: bcc.trim() || null,
          subject: subject.trim(),
          body: body.trim()
        })
      });
      const payload = (await response.json()) as GmailPayload;
      if (!response.ok || !payload.ok) {
        throw new Error(payload.error ?? "Could not send email.");
      }
      setSendMessage("Email sent successfully.");
      setBody("");
      setSubject("");
      setCc("");
      setBcc("");
      void loadMessages();
    } catch (sendErr) {
      setSendError(sendErr instanceof Error ? sendErr.message : "Could not send email.");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
        Loading Gmail inbox...
      </p>
    );
  }

  if (error) {
    return <p className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>;
  }

  return (
    <section className="space-y-3">
      {messages.length === 0 ? (
        <EmptyState
          title="No recent inbox messages"
          description="Reconnect Google or check Gmail permissions in Settings."
        />
      ) : (
        <div className="grid gap-3 xl:grid-cols-[380px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-border bg-white shadow-card">
            <div className="border-b border-border px-3 py-2 text-sm font-semibold text-slate-900">
              Inbox (grouped by sender)
            </div>
            <div className="border-b border-slate-100 px-3 py-2">
              <input
                value={mailboxSearch}
                onChange={(event) => setMailboxSearch(event.target.value)}
                placeholder="Search mailbox..."
                className="w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm outline-none ring-accent focus:ring-2"
              />
            </div>
            <div className="max-h-[520px] overflow-y-auto">
              {visibleSenderGroups.length === 0 ? (
                <p className="px-3 py-3 text-sm text-slate-500">No emails match your search.</p>
              ) : null}
              {visibleSenderGroups.map((group) => {
                const active = selectedSenderGroup?.senderKey === group.senderKey;
                return (
                  <button
                    key={group.senderKey}
                    onClick={() => {
                      setSelectedSenderKey(group.senderKey);
                      setSelectedId(group.items[0]?.id ?? null);
                    }}
                    className={`w-full border-b border-slate-100 px-3 py-2 text-left transition ${
                      active ? "bg-indigo-50" : "hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-xs text-slate-500">{group.senderLabel}</p>
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-700">
                        {group.count}
                      </span>
                    </div>
                    <p className="truncate text-sm font-medium text-slate-900">{group.latestSubject}</p>
                    <p className="truncate text-xs text-slate-500">{group.latestSnippet}</p>
                    <p className="mt-1 text-[11px] text-slate-400">{formatDateLabel(group.latestDate)}</p>
                  </button>
                );
              })}
            </div>
          </aside>

          <article className="rounded-2xl border border-border bg-white p-4 shadow-card">
            {selectedSenderGroup ? (
              <>
                <div className="mb-3 border-b border-slate-100 pb-3">
                  <h4 className="text-base font-semibold text-slate-900">{selectedSenderGroup.senderLabel}</h4>
                  <p className="mt-1 text-xs text-slate-500">
                    {selectedSenderGroup.count} message{selectedSenderGroup.count === 1 ? "" : "s"} from this sender
                  </p>
                </div>

                <div className="grid gap-3 lg:grid-cols-[300px_minmax(0,1fr)]">
                  <div className="max-h-[420px] overflow-y-auto rounded-xl border border-slate-100">
                    {selectedSenderGroup.items.map((message) => {
                      const active = selectedMessage?.id === message.id;
                      return (
                        <button
                          key={message.id}
                          onClick={() => setSelectedId(message.id)}
                          className={`w-full border-b border-slate-100 px-3 py-2 text-left ${
                            active ? "bg-indigo-50" : "hover:bg-slate-50"
                          }`}
                        >
                          <p className="truncate text-sm font-medium text-slate-900">{message.subject}</p>
                          <p className="truncate text-xs text-slate-500">{message.snippet}</p>
                          <p className="mt-1 text-[11px] text-slate-400">{formatDateLabel(message.date)}</p>
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    {selectedMessage ? (
                      <>
                        <h5 className="text-base font-semibold text-slate-900">{selectedMessage.subject}</h5>
                        <p className="mt-1 text-xs text-slate-500">
                          From: {selectedMessage.from ?? "Unknown sender"}
                        </p>
                        {selectedMessage.to ? (
                          <p className="mt-1 text-xs text-slate-500">To: {selectedMessage.to}</p>
                        ) : null}
                        <p className="mt-1 text-xs text-slate-400">{formatDateLabel(selectedMessage.date)}</p>
                        <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700">
                          {selectedMessage.snippet}
                        </p>
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">Select a message to preview.</p>
                    )}
                  </div>
                </div>
              </>
            ) : (
              <p className="text-sm text-slate-500">Select a sender to preview their emails.</p>
            )}
          </article>
        </div>
      )}

      <button
        onClick={() => {
          setComposeOpen(true);
          setComposeMinimized(false);
        }}
        className="fixed bottom-6 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white shadow-lg transition hover:bg-indigo-700 lg:right-[252px]"
      >
        <PencilLine className="h-4 w-4" />
        Compose Email
      </button>

      {composeOpen ? (
        <div
          className={`fixed bottom-4 right-4 z-50 w-[95vw] max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl lg:right-[252px] ${
            composeMinimized ? "h-12" : "h-[78vh] max-h-[780px]"
          }`}
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <h3 className="text-sm font-semibold text-slate-900">New Message</h3>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setComposeMinimized((prev) => !prev)}
                className="rounded p-1 text-slate-600 hover:bg-slate-200"
                aria-label="Minimize compose"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
              <button
                onClick={() => setComposeOpen(false)}
                className="rounded p-1 text-slate-600 hover:bg-slate-200"
                aria-label="Close compose"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>

          {!composeMinimized ? (
            <div className="flex h-[calc(100%-49px)] flex-col">
              <div className="space-y-0 border-b border-slate-200 px-4">
                <input
                  value={to}
                  onChange={(event) => setTo(event.target.value)}
                  placeholder="To"
                  className="w-full border-0 border-b border-slate-200 px-0 py-3 text-sm outline-none"
                />
                <div className="grid gap-0 sm:grid-cols-2 sm:gap-3">
                  <input
                    value={cc}
                    onChange={(event) => setCc(event.target.value)}
                    placeholder="Cc"
                    className="w-full border-0 border-b border-slate-200 px-0 py-3 text-sm outline-none"
                  />
                  <input
                    value={bcc}
                    onChange={(event) => setBcc(event.target.value)}
                    placeholder="Bcc"
                    className="w-full border-0 border-b border-slate-200 px-0 py-3 text-sm outline-none"
                  />
                </div>
                <input
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="Subject"
                  className="w-full border-0 px-0 py-3 text-sm outline-none"
                />
              </div>

              <textarea
                value={body}
                onChange={(event) => setBody(event.target.value)}
                placeholder="Write your message..."
                className="h-full w-full resize-none px-4 py-3 text-sm outline-none"
              />

              <div className="border-t border-slate-200 px-4 py-3">
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => void sendEmail()}
                    disabled={sending}
                    className="rounded-full bg-indigo-600 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  >
                    {sending ? "Sending..." : "Send"}
                  </button>
                  <button
                    onClick={() => void loadMessages()}
                    className="rounded-lg border border-border px-3 py-2 text-xs text-slate-700"
                  >
                    Refresh inbox
                  </button>
                </div>
                {sendMessage ? (
                  <p className="mt-2 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700">
                    {sendMessage}
                  </p>
                ) : null}
                {sendError ? (
                  <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">
                    {sendError}
                  </p>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
