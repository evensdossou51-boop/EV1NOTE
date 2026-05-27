"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as chrono from "chrono-node";
import {
  CalendarDays,
  CheckSquare2,
  ChevronDown,
  Filter,
  Mic,
  PencilLine,
  SendHorizontal,
  Sparkles
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { DEFAULT_EVENT_DURATION_MINUTES, DEFAULT_REMINDER_MINUTES } from "@/lib/constants";
import { formatDateTime, isSameNYDate } from "@/lib/date";
import { DashboardLayout } from "@/components/dashboard/DashboardLayout";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { TopBar } from "@/components/dashboard/TopBar";
import {
  clearTutorialState,
  readTutorialState,
  writeTutorialState
} from "@/lib/tutorial";
import { isProPlan, type PlanTier } from "@/lib/billing";
import type {
  CalendarItemRow,
  GoogleCalendarOption,
  NoteRow,
  ParsedInput,
  Priority,
  UserContactRow
} from "@/lib/types";
import type { GoogleTaskListOption } from "@/lib/google-tasks";

interface DashboardClientProps {
  initialNotes: NoteRow[];
  initialEvents: CalendarItemRow[];
  googleConnected: boolean;
  planTier: PlanTier;
  showTutorial: boolean;
  firstName: string;
  displayName?: string | null;
  email?: string | null;
  avatarDataUrl?: string | null;
}

interface ActivityItem {
  id: string;
  label: string;
  timestamp: string;
}

interface DashboardScheduleItem {
  id: string;
  title: string;
  start: string;
  end?: string;
  location?: string | null;
  status?: "pending" | "completed";
  localEventId?: string | null;
}

interface WeeklyGoogleTaskItem {
  id: string;
  title: string;
  due?: string | null;
  status?: string;
}

interface RecipientSummary {
  queued?: number;
  skipped?: number;
  unresolvedMentions?: string[];
}

interface ConflictSuggestion {
  startDateTime: string;
  endDateTime: string;
}

interface PendingConflict {
  parsed: ParsedInput;
  rawInput: string;
  conflictPreview: string;
  suggestions: ConflictSuggestion[];
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
}

interface AiChatResponse {
  conversationId: string;
  reply: string;
  action:
    | "chat"
    | "summarize_day"
    | "create_note"
    | "create_task"
    | "create_event"
    | "clarify";
  parsed: ParsedInput | null;
  needsConfirmation: boolean;
  confidence: number;
  model: string;
}

type PendingAction =
  | {
      id: string;
      kind: "note";
      payload: {
        title: string;
        content: string;
        priority: Priority;
      };
    }
  | {
      id: string;
      kind: "event";
      payload: {
        type: "event";
        title: string;
        description: string;
        start_time: string;
        end_time: string;
        reminder_minutes: number;
        location: string | null;
        google_calendar_id: string | null;
        priority: Priority;
        add_google_meet?: boolean;
      };
    };

const PENDING_ACTIONS_KEY = "easynote_pending_actions";
const OFFLINE_NOTES_KEY = "easynote_offline_notes";
const OFFLINE_EVENTS_KEY = "easynote_offline_events";
const LOCAL_ID_PREFIX = "local-";
const DASHBOARD_TUTORIAL_STEPS = [
  {
    title: "Capture Input",
    description:
      "Type one natural sentence here and EasyNote decides if it is a note, event, or task.",
    target: "capture"
  },
  {
    title: "Action Buttons",
    description:
      "Use Smart Add or the mic. EasyNote auto-detects note, event, or task from your sentence.",
    target: "actions"
  },
] as const;

function readJSON<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  const raw = localStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJSON(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, JSON.stringify(value));
}

function isLocalId(id: string): boolean {
  return id.startsWith(LOCAL_ID_PREFIX);
}

function inferPriority(text: string): Priority {
  const value = text.toLowerCase();
  if (value.includes("urgent") || value.includes("high priority")) return "high";
  if (value.includes("low priority")) return "low";
  return "normal";
}

function parseReminderMinutes(text: string): number {
  const match = text.match(/remind me (\d+)\s*(minute|minutes|min)\b/i);
  if (!match) return DEFAULT_REMINDER_MINUTES;
  const value = Number(match[1]);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_REMINDER_MINUTES;
  return value;
}

function normalizeVoiceTranscript(raw: string): string {
  const compact = raw.replace(/\s+/g, " ").trim();
  if (!compact) return "";
  const words = compact.split(" ");
  const deduped: string[] = [];
  for (const word of words) {
    const last = deduped[deduped.length - 1];
    if (last && last.toLowerCase() === word.toLowerCase()) continue;
    deduped.push(word);
  }
  return deduped.join(" ").trim();
}

function isTaskIntent(text: string): boolean {
  const value = text.trim().toLowerCase();
  return (
    /^\s*task\s*:/.test(value) ||
    /^\s*task\s+/.test(value) ||
    /^(create|add|set|make)\s+(a\s+)?task\b/.test(value) ||
    /\bto[\s-]?do\b/.test(value)
  );
}

function formatRecipientSummary(summary?: RecipientSummary | null): string {
  if (!summary) return "";
  const parts: string[] = [];
  if ((summary.queued ?? 0) > 0) {
    parts.push(`${summary.queued} recipient${summary.queued === 1 ? "" : "s"} queued`);
  }
  if ((summary.skipped ?? 0) > 0) {
    parts.push(`${summary.skipped} skipped`);
  }
  if ((summary.unresolvedMentions?.length ?? 0) > 0) {
    parts.push(`missing: ${summary.unresolvedMentions?.join(", ")}`);
  }
  return parts.length > 0 ? ` (${parts.join(" | ")})` : "";
}

function isExplicitNoteIntent(text: string): boolean {
  return (
    /^\s*note\s*:/i.test(text) ||
    /\b(take note|note this|just a note|save a note)\b/i.test(text)
  );
}

function hasDateTimeIntent(text: string): boolean {
  const parsed = chrono.parse(text, new Date(), { forwardDate: true });
  return parsed.length > 0;
}

function detectRecurrenceRule(text: string): string | null {
  const value = text.toLowerCase();
  if (/\bevery day\b|\bdaily\b/.test(value)) return "RRULE:FREQ=DAILY";
  if (/\bevery weekday\b/.test(value)) return "RRULE:FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
  if (/\bevery week\b|\bweekly\b/.test(value)) return "RRULE:FREQ=WEEKLY";
  if (/\bevery month\b|\bmonthly\b/.test(value)) return "RRULE:FREQ=MONTHLY";
  if (/\bevery year\b|\byearly\b|\bannually\b/.test(value)) return "RRULE:FREQ=YEARLY";

  const dayMap: Record<string, string> = {
    monday: "MO",
    tuesday: "TU",
    wednesday: "WE",
    thursday: "TH",
    friday: "FR",
    saturday: "SA",
    sunday: "SU"
  };
  const dayMatch = value.match(/\bevery\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?\b/);
  if (dayMatch) {
    return `RRULE:FREQ=WEEKLY;BYDAY=${dayMap[dayMatch[1]]}`;
  }
  return null;
}

function buildConflictReply(conflictPreview: string, suggestions: ConflictSuggestion[]) {
  const suggestedText =
    suggestions.length > 0
      ? ` I can move it to ${suggestions
          .slice(0, 3)
          .map((slot) => formatDateTime(slot.startDateTime))
          .join(", ")}.`
      : " I do not see a clean alternate slot yet.";

  return `I found a scheduling conflict with ${conflictPreview}.${suggestedText} Would you like me to use one of those times, create it anyway, or cancel?`;
}

function resolveTypedConflictChoice(text: string, suggestions: ConflictSuggestion[]) {
  const lower = text.toLowerCase().trim();
  if (/\b(cancel|stop|never mind|nevermind|no)\b/.test(lower)) {
    return { action: "cancel" as const };
  }
  if (/\b(create anyway|anyway|yes|go ahead|still create|keep it)\b/.test(lower)) {
    return { action: "create_anyway" as const };
  }

  const ordinalMatch = lower.match(/\b(first|1st|one|second|2nd|two|third|3rd|three)\b/);
  if (ordinalMatch) {
    const value = ordinalMatch[1];
    const index = ["first", "1st", "one"].includes(value)
      ? 0
      : ["second", "2nd", "two"].includes(value)
        ? 1
        : 2;
    const suggestion = suggestions[index];
    if (suggestion) return { action: "suggested" as const, suggestion };
  }

  const typedTime = lower.match(/\b(\d{1,2})(?::|\s)?(\d{2})?\s*(am|pm)?\b/);
  if (typedTime) {
    const hour = Number(typedTime[1]);
    const minute = typedTime[2] ? Number(typedTime[2]) : 0;
    const meridiem = typedTime[3] ?? "";
    const suggestion = suggestions.find((slot) => {
      const date = new Date(slot.startDateTime);
      let slotHour = date.getHours();
      const slotMinute = date.getMinutes();
      if (meridiem === "pm" && hour < 12) return slotHour === hour + 12 && slotMinute === minute;
      if (meridiem === "am" && hour === 12) return slotHour === 0 && slotMinute === minute;
      if (meridiem === "am") return slotHour === hour && slotMinute === minute;
      slotHour = slotHour % 12 || 12;
      return slotHour === hour && slotMinute === minute;
    });
    if (suggestion) return { action: "suggested" as const, suggestion };
  }

  return null;
}

function isValidBrowserTimeZone(value: string) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format(new Date());
    return true;
  } catch {
    return false;
  }
}

const BOARD_START_HOUR = 8;
const BOARD_END_HOUR = 20;
const BOARD_HOURS = Array.from(
  { length: BOARD_END_HOUR - BOARD_START_HOUR + 1 },
  (_, index) => BOARD_START_HOUR + index
);
const BOARD_HOUR_HEIGHT = 64;
const BOARD_MIN_EVENT_HEIGHT = 28;

function startOfDayLocal(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function startOfWeekMondayLocal(date: Date) {
  const day = date.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  const start = new Date(date);
  start.setDate(date.getDate() + diff);
  return startOfDayLocal(start);
}

function addDaysLocal(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(date.getDate() + days);
  return next;
}

function dayKeyLocal(date: Date) {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function hourMinuteToMinutes(date: Date) {
  return date.getHours() * 60 + date.getMinutes();
}

function boardTimeLabel(hour: number) {
  const period = hour >= 12 ? "PM" : "AM";
  const base = hour % 12 || 12;
  return `${base} ${period}`;
}

function shortRangeLabel(weekStart: Date) {
  const weekEnd = addDaysLocal(weekStart, 6);
  const startLabel = weekStart.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric"
  });
  const endLabel = weekEnd.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric"
  });
  return `${startLabel} - ${endLabel}`;
}

function pastelClassBySeed(seed: string) {
  const classes = [
    "border-indigo-200 bg-indigo-50 text-indigo-700",
    "border-emerald-200 bg-emerald-50 text-emerald-700",
    "border-sky-200 bg-sky-50 text-sky-700",
    "border-violet-200 bg-violet-50 text-violet-700",
    "border-amber-200 bg-amber-50 text-amber-700"
  ];
  const index =
    seed.split("").reduce((acc, char) => acc + char.charCodeAt(0), 0) % classes.length;
  return classes[index];
}

function offlineParseInput(raw: string): ParsedInput {
  const text = raw.trim();
  const startsWithNote = text.toLowerCase().startsWith("note:");
  const priority = inferPriority(text);

  if (startsWithNote) {
    const content = text.replace(/^note:\s*/i, "").trim();
    return {
      type: "note",
      title: content.slice(0, 80) || "Quick Note",
      description: content || text,
      start_time: null,
      end_time: null,
      reminder_minutes: null,
      location: null,
      priority,
      confidence: 0.75,
      add_google_meet: false
    };
  }

  const parsedResults = chrono.parse(text, new Date(), { forwardDate: true });
  const first = parsedResults[0];

  if (!first) {
    return {
      type: "note",
      title: text.slice(0, 80) || "Quick Note",
      description: text,
      start_time: null,
      end_time: null,
      reminder_minutes: null,
      location: null,
      priority,
      confidence: 0.6,
      add_google_meet: false
    };
  }

  const startDate = first.start.date();
  const endDate = first.end?.date();
  const startTime = startDate.toISOString();
  const endTime = (endDate
    ? endDate
    : new Date(startDate.getTime() + DEFAULT_EVENT_DURATION_MINUTES * 60000)
  ).toISOString();

  const titleSeed = text
    .replace(first.text, "")
    .replace(/remind me \d+\s*(minute|minutes|min)\b/gi, "")
    .trim();

  return {
    type: "event",
    title: titleSeed || text.slice(0, 80),
    description: text,
    start_time: startTime,
    end_time: endTime,
    reminder_minutes: parseReminderMinutes(text),
    location: null,
    priority,
    confidence: 0.7,
    add_google_meet: /\b(google meet|meet link|meeting link|video call|online meeting|virtual meeting)\b/i.test(text)
  };
}

const TUTORIAL_STEPS = [
  "Step 1: Type one natural sentence in Ask EasyNote.",
  "Step 2: EasyNote decides if it is a note, event, or task.",
  "Step 3: Pick the calendar destination before creating each schedule item.",
  "Step 4: Review history in Notes, Calendar, and Reminders pages."
];

export function DashboardClient({
  initialNotes,
  initialEvents,
  googleConnected,
  planTier,
  showTutorial,
  firstName,
  displayName,
  email,
  avatarDataUrl
}: DashboardClientProps) {
  const initialProEnabled = isProPlan(planTier);
  const [liveProEnabled, setLiveProEnabled] = useState(initialProEnabled);
  const [input, setInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [calendars, setCalendars] = useState<GoogleCalendarOption[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(false);
  const [calendarLoadError, setCalendarLoadError] = useState<string | null>(null);
  const [selectedCalendarId, setSelectedCalendarId] = useState("all");
  const [selectedCalendarName, setSelectedCalendarName] = useState("All Calendars");
  const [selectedTimeZone, setSelectedTimeZone] = useState("America/New_York");
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const [taskLists, setTaskLists] = useState<GoogleTaskListOption[]>([]);
  const [selectedTaskListId, setSelectedTaskListId] = useState("@default");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [voiceLiveText, setVoiceLiveText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Tell me what you want to capture or schedule. If something needs a decision, I’ll ask you before I do it.",
      createdAt: new Date().toISOString()
    }
  ]);
  const [pendingConflict, setPendingConflict] = useState<PendingConflict | null>(null);
  const [conflictResolving, setConflictResolving] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialStep, setTutorialStep] = useState(0);
  const [tutorialSaving, setTutorialSaving] = useState(false);
  const [tutorialRect, setTutorialRect] = useState<DOMRect | null>(null);
  const [sendingNoteId, setSendingNoteId] = useState<string | null>(null);
  const [contacts, setContacts] = useState<UserContactRow[]>([]);
  const [notes, setNotes] = useState<NoteRow[]>(initialNotes);
  const [events, setEvents] = useState<CalendarItemRow[]>(initialEvents);
  const [todaySchedule, setTodaySchedule] = useState<DashboardScheduleItem[]>([]);
  const [taskPreview, setTaskPreview] = useState<Array<{ id: string; title: string; dueLabel: string }>>([]);
  const [activity, setActivity] = useState<ActivityItem[]>([]);
  const voiceBaseInputRef = useRef("");
  const recognitionRef = useRef<any>(null);
  const captureRef = useRef<HTMLDivElement | null>(null);
  const resolvingConflictRef = useRef(false);
  const eventCreateInFlightRef = useRef<Set<string>>(new Set());
  const tutorialSteps = useMemo(
    () =>
      DASHBOARD_TUTORIAL_STEPS,
    []
  );
  const mentionQuery = useMemo(() => {
    const match = input.match(/@([a-zA-Z0-9._-]*)$/);
    return match?.[1]?.toLowerCase() ?? null;
  }, [input]);
  const mentionSuggestions = useMemo(() => {
    if (!mentionQuery) return [];
    return contacts
      .filter((contact) => contact.display_name.toLowerCase().includes(mentionQuery))
      .slice(0, 5);
  }, [contacts, mentionQuery]);

  const todayEvents = useMemo(
    () =>
      events
        .filter((event) => isSameNYDate(event.start_time))
        .sort((a, b) => +new Date(a.start_time) - +new Date(b.start_time)),
    [events]
  );
  const localScheduleFallback = useMemo(
    () =>
      todayEvents.map((event) => ({
        id: event.id,
        title: event.title,
        start: event.start_time,
        end: event.end_time,
        location: event.location,
        status: event.status,
        localEventId: event.id
      })),
    [todayEvents]
  );
  const proEnabled = liveProEnabled;

  const rightTaskFallback = useMemo(
    () =>
      notes.slice(0, 6).map((note) => ({
        id: note.id,
        title: note.title,
        dueLabel: "From note capture"
      })),
    [notes]
  );

  function showUpgradeMessage(feature: string) {
    setMessage(null);
    setError(`Upgrade to Pro to use ${feature}. Open Settings > My Account.`);
  }

  function addChatMessage(role: ChatMessage["role"], text: string) {
    setChatMessages((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        role,
        text,
        createdAt: new Date().toISOString()
      }
    ].slice(-8));
  }

  function toAgentMessages(nextUserMessage: string) {
    return [
      ...chatMessages.map((chat) => ({
        role: chat.role,
        text: chat.text
      })),
      { role: "user" as const, text: nextUserMessage }
    ].slice(-10);
  }

  function buildAgentContext() {
    return {
      timezone: selectedTimeZone,
      todayEvents: scheduleItems.slice(0, 12).map((item) => ({
        title: item.title,
        start: item.start,
        end: item.end ?? null
      })),
      tasks: dashboardTasks.slice(0, 12).map((task) => ({
        title: task.title,
        dueLabel: task.dueLabel
      }))
    };
  }

  async function getGoogleAccessToken() {
    const supabase = createClient();
    const { data } = await supabase.auth.getSession();
    return data.session?.provider_token ?? null;
  }

  async function loadCalendars() {
    setCalendarLoading(true);
    setCalendarLoadError(null);
    try {
      const response = await fetch("/api/google/calendars");
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to load calendars.");
      }
      const list = (payload.calendars ?? []) as GoogleCalendarOption[];
      setCalendars(list);
      if (list.length === 0) {
        setSelectedCalendarId("all");
        setSelectedCalendarName("All Calendars");
        return;
      }

      setSelectedCalendarId((prev) => {
        if (prev === "all") return prev;
        if (list.some((calendar) => calendar.id === prev)) return prev;
        const writable =
          list.find((calendar) => calendar.primary) ??
          list.find(
            (calendar) => calendar.accessRole === "owner" || calendar.accessRole === "writer"
          );
        return writable?.id ?? "all";
      });
    } catch (calendarError) {
      setCalendarLoadError(
        calendarError instanceof Error ? calendarError.message : "Unable to load calendars."
      );
    } finally {
      setCalendarLoading(false);
    }
  }

  async function loadTaskLists() {
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      return;
    }

    try {
      const response = await fetch("/api/google-tasklists");
      if (!response.ok) {
        return;
      }

      const payload = await response.json();
      const lists = (payload.taskLists ?? []) as GoogleTaskListOption[];
      setTaskLists(lists);
      if (lists.length > 0) {
        setSelectedTaskListId((prev) => prev || lists[0].id);
      }
    } catch {
      // Ignore transient network errors so reconnect events do not throw runtime exceptions.
    }
  }

  async function loadContacts() {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const response = await fetch("/api/contacts");
      if (!response.ok) return;
      const payload = await response.json();
      setContacts((payload.contacts ?? []) as UserContactRow[]);
    } catch {
      // ignore transient failures
    }
  }

  async function loadWeeklyTasks() {
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    try {
      const start = new Date();
      const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
      const params = new URLSearchParams({
        weekStart: start.toISOString(),
        weekEnd: end.toISOString()
      });
      const response = await fetch(`/api/google/tasks/weekly?${params.toString()}`);
      if (!response.ok) return;

      const payload = (await response.json()) as {
        tasks?: WeeklyGoogleTaskItem[];
      };
      const liveTasks = (payload.tasks ?? []).filter(
        (task) => task.status !== "completed"
      );
      setTaskPreview(
        liveTasks.slice(0, 8).map((task) => ({
          id: task.id,
          title: task.title,
          dueLabel: task.due ? formatDateTime(task.due) : "No due time"
        }))
      );
    } catch {
      // ignore transient failures
    }
  }

  async function loadTodaySchedule(calendarId: string, timeZone: string) {
    try {
      const params = new URLSearchParams({
        calendarId,
        timeZone
      });
      const response = await fetch(`/api/google/events/today?${params.toString()}`);
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Unable to load today schedule.");
      }
      const next = (payload.events ?? []) as Array<{
        id: string;
        title: string;
        start: string | null;
        end: string | null;
        location: string | null;
        calendarId?: string | null;
      }>;
      const localByGoogleId = new Map(
        events
          .filter((item) => Boolean(item.google_calendar_event_id))
          .map((item) => [
            `${item.google_calendar_id ?? "primary"}::${item.google_calendar_event_id}`,
            item
          ])
      );
      setTodaySchedule(
        next
          .filter((event) => Boolean(event.start))
          .map((event) => ({
            id: `google-${event.calendarId ?? "primary"}-${event.id}`,
            title: event.title,
            start: event.start ?? new Date().toISOString(),
            end: event.end ?? undefined,
            location: event.location,
            localEventId:
              localByGoogleId.get(`${event.calendarId ?? "primary"}::${event.id}`)?.id ?? null,
            status:
              localByGoogleId.get(`${event.calendarId ?? "primary"}::${event.id}`)?.status ??
              "pending"
          }))
      );
    } catch {
      // Keep local schedule fallback below.
    }
  }

  async function checkConflicts(startTime: string, endTime: string) {
    const response = await fetch("/api/google/events/check-conflict", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        calendarId: selectedCalendarId === "all" ? "primary" : selectedCalendarId,
        startDateTime: startTime,
        endDateTime: endTime,
        timeZone: selectedTimeZone
      })
    });
    if (!response.ok) {
      return {
        conflict: false,
        conflicts: [] as Array<{ title: string; start: string | null }>,
        suggestedAlternates: [] as Array<{ startDateTime: string; endDateTime: string }>
      };
    }
    return (await response.json()) as {
      conflict: boolean;
      conflicts: Array<{ title: string; start: string | null }>;
      suggestedAlternates: Array<{ startDateTime: string; endDateTime: string }>;
    };
  }

  function startVoiceCapture() {
    if (!proEnabled) {
      showUpgradeMessage("voice input");
      return;
    }
    if (!voiceSupported) return;
    if (listening) {
      recognitionRef.current?.stop?.();
      return;
    }
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError("Voice capture is not supported on this browser.");
      return;
    }

    const recognition = new SpeechRecognition();
    recognitionRef.current = recognition;
    recognition.lang = navigator.language || "en-US";
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    voiceBaseInputRef.current = input.trim();
    setVoiceLiveText("");
    setError(null);
    setMessage(null);

    recognition.onresult = (event: any) => {
      let interimText = "";
      let finalText = "";
      for (let i = event.resultIndex ?? 0; i < (event?.results?.length ?? 0); i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript ?? "";
        if (result?.isFinal) {
          finalText += ` ${transcript}`;
        } else {
          interimText += ` ${transcript}`;
        }
      }

      const cleanInterim = normalizeVoiceTranscript(interimText);
      if (cleanInterim) {
        setVoiceLiveText(cleanInterim);
      }

      const cleanFinal = normalizeVoiceTranscript(finalText);
      if (cleanFinal) {
        const base = voiceBaseInputRef.current;
        const composed = base ? `${base} ${cleanFinal}`.trim() : cleanFinal;
        setInput(composed);
        setVoiceLiveText("");
        const targetMode = isTaskIntent(cleanFinal) ? "task" : "auto";
        void handleCapture(targetMode, composed);
      }
    };
    recognition.onerror = () => {
      setError("Voice capture failed. Please try again.");
      setVoiceLiveText("");
      recognitionRef.current = null;
      setListening(false);
    };
    recognition.onend = () => {
      setVoiceLiveText("");
      recognitionRef.current = null;
      setListening(false);
    };

    setListening(true);
    recognition.start();
  }

  function pushActivity(item: string) {
    const stamp = new Date();
    setActivity((prev) => [
      {
        id: crypto.randomUUID(),
        label: item,
        timestamp: stamp.toLocaleString()
      },
      ...prev
    ].slice(0, 12));
  }

  function resolveCalendarForCreate() {
    if (selectedCalendarId !== "all") {
      const selected = calendars.find((calendar) => calendar.id === selectedCalendarId);
      if (selected && (selected.accessRole === "owner" || selected.accessRole === "writer")) {
        return selected.id;
      }
    }

    const primary = calendars.find((calendar) => calendar.primary);
    if (primary && (primary.accessRole === "owner" || primary.accessRole === "writer")) {
      return primary.id;
    }

    const writable = calendars.find(
      (calendar) => calendar.accessRole === "owner" || calendar.accessRole === "writer"
    );
    return writable?.id ?? "primary";
  }

  function applyMentionSuggestion(name: string) {
    setInput((prev) => prev.replace(/@([a-zA-Z0-9._-]*)$/, `@${name} `));
  }

  function handleSearchSubmit() {
    const q = searchQuery.trim();
    if (!q) return;
    window.location.href = `/search?q=${encodeURIComponent(q)}`;
  }

  function enqueueAction(action: PendingAction) {
    const current = readJSON<PendingAction[]>(PENDING_ACTIONS_KEY, []);
    const next = [...current, action];
    writeJSON(PENDING_ACTIONS_KEY, next);
    setPendingCount(next.length);
  }

  function persistOfflineNote(note: NoteRow) {
    const current = readJSON<NoteRow[]>(OFFLINE_NOTES_KEY, []);
    writeJSON(OFFLINE_NOTES_KEY, [note, ...current].slice(0, 50));
  }

  function persistOfflineEvent(event: CalendarItemRow) {
    const current = readJSON<CalendarItemRow[]>(OFFLINE_EVENTS_KEY, []);
    writeJSON(OFFLINE_EVENTS_KEY, [event, ...current].slice(0, 50));
  }

  function removeOfflineLocalRecord(id: string, kind: "note" | "event") {
    if (kind === "note") {
      const next = readJSON<NoteRow[]>(OFFLINE_NOTES_KEY, []).filter((n) => n.id !== id);
      writeJSON(OFFLINE_NOTES_KEY, next);
    } else {
      const next = readJSON<CalendarItemRow[]>(OFFLINE_EVENTS_KEY, []).filter(
        (e) => e.id !== id
      );
      writeJSON(OFFLINE_EVENTS_KEY, next);
    }

    const remaining = readJSON<PendingAction[]>(PENDING_ACTIONS_KEY, []).filter(
      (action) => action.id !== id
    );
    writeJSON(PENDING_ACTIONS_KEY, remaining);
    setPendingCount(remaining.length);
  }

  const currentTutorialStep = tutorialSteps[tutorialStep] ?? null;

  const currentTutorialTarget = useMemo(() => {
    if (!currentTutorialStep) return null;
    if (currentTutorialStep.target === "capture") return captureRef.current;
    if (currentTutorialStep.target === "actions") return captureRef.current;
    return null;
  }, [currentTutorialStep]);

  const refreshTutorialRect = useCallback(() => {
    const node = currentTutorialTarget;
    if (!node) {
      setTutorialRect(null);
      return;
    }
    setTutorialRect(node.getBoundingClientRect());
  }, [currentTutorialTarget]);

  async function completeTutorial() {
    if (tutorialSaving) return;
    setTutorialSaving(true);
    try {
      await fetch("/api/onboarding/tutorial-complete", { method: "POST" });
    } finally {
      clearTutorialState();
      setTutorialOpen(false);
      setTutorialSaving(false);
    }
  }

  async function skipTutorial() {
    await completeTutorial();
  }

  function goToNextTutorialStep() {
    if (tutorialStep >= tutorialSteps.length - 1) {
      void completeTutorial();
      return;
    }

    setTutorialStep((prev) => {
      const next = prev + 1;
      writeTutorialState({ active: true, phase: "dashboard", step: next });
      return next;
    });
  }

  async function syncPendingActions() {
    if (!navigator.onLine || syncing) return;

    const pending = readJSON<PendingAction[]>(PENDING_ACTIONS_KEY, []);
    if (pending.length === 0) {
      setPendingCount(0);
      return;
    }

    setSyncing(true);
    const remaining: PendingAction[] = [];

    for (const action of pending) {
      try {
        if (action.kind === "note") {
          const noteRes = await fetch("/api/create-note", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(action.payload)
          });
          if (!noteRes.ok) throw new Error("Could not sync note.");
          const noteJson = await noteRes.json();
          setNotes((prev) => [noteJson.note as NoteRow, ...prev.filter((n) => n.id !== action.id)]);
          const offlineNotes = readJSON<NoteRow[]>(OFFLINE_NOTES_KEY, []).filter(
            (item) => item.id !== action.id
          );
          writeJSON(OFFLINE_NOTES_KEY, offlineNotes);
          pushActivity(`Synced note: ${action.payload.title}`);
        } else {
          const eventRes = await fetch("/api/create-calendar-item", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(action.payload)
          });
          if (!eventRes.ok) throw new Error("Could not sync calendar event.");
          const eventJson = await eventRes.json();
          setEvents((prev) => [
            eventJson.calendarItem as CalendarItemRow,
            ...prev.filter((e) => e.id !== action.id)
          ]);
          const offlineEvents = readJSON<CalendarItemRow[]>(OFFLINE_EVENTS_KEY, []).filter(
            (item) => item.id !== action.id
          );
          writeJSON(OFFLINE_EVENTS_KEY, offlineEvents);
          pushActivity(`Synced event: ${action.payload.title}`);
        }
      } catch {
        remaining.push(action);
      }
    }

    writeJSON(PENDING_ACTIONS_KEY, remaining);
    setPendingCount(remaining.length);
    setSyncing(false);
  }

  async function saveOffline(parsed: ParsedInput) {
    const localId = `${LOCAL_ID_PREFIX}${crypto.randomUUID()}`;
    const now = new Date().toISOString();

    if (parsed.type === "note") {
      const note: NoteRow = {
        id: localId,
        user_id: "offline",
        title: parsed.title,
        content: parsed.description,
        category: "offline",
        priority: parsed.priority,
        created_at: now
      };
      setNotes((prev) => [note, ...prev].slice(0, 20));
      persistOfflineNote(note);
      enqueueAction({
        id: localId,
        kind: "note",
        payload: {
          title: parsed.title,
          content: parsed.description,
          priority: parsed.priority
        }
      });
      pushActivity(`Saved offline note: ${parsed.title}`);
    } else {
      const event: CalendarItemRow = {
        id: localId,
        user_id: "offline",
        title: parsed.title,
        description: parsed.description,
        location: parsed.location,
        start_time: parsed.start_time ?? now,
        end_time: parsed.end_time ?? now,
        reminder_minutes: parsed.reminder_minutes ?? DEFAULT_REMINDER_MINUTES,
        status: "pending",
        google_calendar_event_id: null,
        created_at: now,
        completed_at: null,
        reminder_channel: "google",
        reminder_target: null,
        reminder_status: "pending",
        reminder_sent_at: null,
        reminder_error: null,
        reminder_attempt_count: 0,
        reminder_next_retry_at: null,
        reminder_last_attempt_at: null,
        reminder_provider: null,
        reminder_external_id: null,
        twilio_message_sid: null,
        reminder_delivery_status_updated_at: null,
        google_calendar_id: selectedCalendarId
      };
      setEvents((prev) => [event, ...prev]);
      persistOfflineEvent(event);
      enqueueAction({
        id: localId,
        kind: "event",
        payload: {
          type: "event",
          title: parsed.title,
          description: parsed.description,
          start_time: event.start_time,
          end_time: event.end_time,
          reminder_minutes: event.reminder_minutes,
          location: event.location,
          google_calendar_id: selectedCalendarId,
          priority: parsed.priority,
          add_google_meet: parsed.add_google_meet ?? false
        }
      });
      pushActivity(`Saved offline event: ${parsed.title}`);
    }
  }

  async function createTaskFromParsed(
    parsed: ParsedInput,
    googleAccessToken: string | null,
    rawInput: string
  ) {
    const cleanedInput = rawInput.replace(/^\s*task\s*:/i, "").trim();
    const title = parsed.title?.trim() || cleanedInput.slice(0, 80) || "New Task";
    const notes = parsed.description?.trim() || cleanedInput || rawInput.trim();
    const dueAt = parsed.start_time ?? null;

    const taskRes = await fetch("/api/create-task", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        notes,
        due_at: dueAt,
        task_list_id: selectedTaskListId || "@default",
        googleAccessToken,
        source_text: rawInput
      })
    });

    if (!taskRes.ok) {
      const body = await taskRes.json();
      throw new Error(body.error ?? "Could not create Google Task.");
    }
    const taskJson = await taskRes.json();

    setTaskPreview((prev) => [
      {
        id: crypto.randomUUID(),
        title,
        dueLabel: dueAt ? formatDateTime(dueAt) : "No due time"
      },
      ...prev
    ].slice(0, 6));
    void loadWeeklyTasks();
    pushActivity(`Task created: ${title}`);
    const recipientText = formatRecipientSummary(
      (taskJson as { recipientSummary?: RecipientSummary }).recipientSummary
    );
    setMessage(
      `Task added to Google Tasks.${recipientText}`
    );
    addChatMessage("assistant", `Done. I added "${title}" to Google Tasks${recipientText}.`);
  }

  async function createEventFromParsed(
    parsed: ParsedInput,
    googleAccessToken: string | null,
    rawInput: string
  ) {
    const calendarIdForCreate = resolveCalendarForCreate();
    const recurrenceRule = detectRecurrenceRule(rawInput);
    const createKey = [
      parsed.title.trim().toLowerCase(),
      parsed.start_time ?? "",
      parsed.end_time ?? "",
      calendarIdForCreate,
      parsed.add_google_meet ? "meet" : "no-meet"
    ].join("|");

    if (eventCreateInFlightRef.current.has(createKey)) {
      addChatMessage("assistant", "I’m already creating that event. I’ll confirm once it finishes.");
      return;
    }
    eventCreateInFlightRef.current.add(createKey);

    try {
      const eventRes = await fetch("/api/create-calendar-item", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...parsed,
          google_calendar_id: calendarIdForCreate,
          googleAccessToken,
          source_text: rawInput,
          recurrence_rule: recurrenceRule,
          add_google_meet: parsed.add_google_meet ?? false
        })
      });

      if (!eventRes.ok) {
        const body = await eventRes.json();
        throw new Error(body.error ?? "Could not create calendar event.");
      }

      const eventJson = await eventRes.json();
      setEvents((prev) => {
        const nextItem = eventJson.calendarItem as CalendarItemRow;
        return [nextItem, ...prev.filter((item) => item.id !== nextItem.id)];
      });

      if ((eventJson as { duplicate?: boolean }).duplicate) {
        setMessage("Duplicate event prevented. Existing event kept.");
        addChatMessage("assistant", "I found that event already on your calendar, so I kept the existing one.");
        return;
      }

      pushActivity(`Event created: ${parsed.title}`);
      const recipientText = formatRecipientSummary(
        (eventJson as { recipientSummary?: RecipientSummary }).recipientSummary
      );
      const meetLink = (eventJson as { googleMeetLink?: string | null }).googleMeetLink ?? null;
      const meetText = parsed.add_google_meet
        ? meetLink
          ? ` Google Meet link: ${meetLink}`
          : " Google Meet link requested."
        : "";
      setMessage(`Event created.${recipientText}${parsed.add_google_meet ? " Google Meet included." : ""}`);
      addChatMessage(
        "assistant",
        `Done. I created "${parsed.title}" on your calendar${recipientText}.${meetText}`.trim()
      );
    } finally {
      eventCreateInFlightRef.current.delete(createKey);
    }
  }

  async function createNoteFromParsed(parsed: ParsedInput, rawInput: string) {
    const noteRes = await fetch("/api/create-note", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: parsed.title,
        content: parsed.description,
        priority: parsed.priority,
        source_text: rawInput
      })
    });

    if (!noteRes.ok) {
      const body = await noteRes.json();
      throw new Error(body.error ?? "Could not save note.");
    }

    const noteJson = await noteRes.json();
    setNotes((prev) => [noteJson.note as NoteRow, ...prev].slice(0, 20));
    pushActivity(`Note saved: ${parsed.title}`);
    const recipientText = formatRecipientSummary(
      (noteJson as { recipientSummary?: RecipientSummary }).recipientSummary
    );
    setMessage(`Note saved.${recipientText}`);
    addChatMessage("assistant", `Done. I saved "${parsed.title}" as a note${recipientText}.`);
  }

  async function resolvePendingConflict(
    action: "suggested" | "create_anyway" | "cancel",
    suggestion?: ConflictSuggestion,
    recordUserChoice = true
  ) {
    if (resolvingConflictRef.current) return;
    if (!pendingConflict) return;
    const conflictToResolve = pendingConflict;

    if (action === "cancel") {
      if (recordUserChoice) addChatMessage("user", "Cancel");
      setPendingConflict(null);
      addChatMessage("assistant", "No problem. I cancelled that event so nothing was added to your calendar.");
      setMessage(null);
      return;
    }

    if (recordUserChoice) {
      addChatMessage(
        "user",
        action === "suggested" && suggestion
          ? `Use ${formatDateTime(suggestion.startDateTime)}`
          : "Create anyway"
      );
    }
    resolvingConflictRef.current = true;
    setConflictResolving(true);
    setLoading(true);
    setError(null);
    setMessage(null);
    setPendingConflict(null);
    try {
      const googleAccessToken = await getGoogleAccessToken();
      const parsed =
        action === "suggested" && suggestion
          ? {
              ...conflictToResolve.parsed,
              start_time: suggestion.startDateTime,
              end_time: suggestion.endDateTime
            }
          : conflictToResolve.parsed;

      await createEventFromParsed(parsed, googleAccessToken, conflictToResolve.rawInput);
      setInput("");
    } catch (conflictActionError) {
      setPendingConflict(conflictToResolve);
      setError(
        conflictActionError instanceof Error
          ? conflictActionError.message
          : "Could not finish that calendar action."
      );
    } finally {
      resolvingConflictRef.current = false;
      setConflictResolving(false);
      setLoading(false);
    }
  }

  async function handleCapture(
    mode: "auto" | "task" = "auto",
    rawInputOverride?: string
  ) {
    const rawInput = (rawInputOverride ?? input).trim();
    if (!rawInput) return;

    addChatMessage("user", rawInput);
    setInput("");

    if (resolvingConflictRef.current) {
      addChatMessage("assistant", "I’m finishing that calendar update now. Send the next request after I confirm it.");
      return;
    }

    if (pendingConflict) {
      const choice = resolveTypedConflictChoice(rawInput, pendingConflict.suggestions);
      if (!choice) {
        addChatMessage(
          "assistant",
          "I’m still waiting on that conflict decision. You can type “use 6:30,” “create anyway,” or “cancel.”"
        );
        return;
      }
      await resolvePendingConflict(choice.action, choice.suggestion, false);
      return;
    }

    setLoading(true);
    setError(null);
    setMessage(null);
    setPendingConflict(null);

    try {
      if (!navigator.onLine) {
        if (mode === "task" || isTaskIntent(rawInput)) {
          throw new Error("You are offline. Reconnect to add Google Tasks.");
        }
        const parsed = offlineParseInput(rawInput);
        await saveOffline(parsed);
        setInput("");
        return;
      }

      const chatRes = await fetch("/api/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: rawInput,
          conversationId,
          recentMessages: toAgentMessages(rawInput),
          context: buildAgentContext()
        })
      });

      const chatJson = await chatRes.json();
      if (!chatRes.ok) {
        throw new Error(chatJson.error ?? "EasyNote could not answer that.");
      }

      const aiResult = chatJson as AiChatResponse;
      setConversationId(aiResult.conversationId);

      if (
        aiResult.action === "chat" ||
        aiResult.action === "summarize_day" ||
        aiResult.action === "clarify"
      ) {
        addChatMessage("assistant", aiResult.reply);
        return;
      }

      if (!aiResult.parsed) {
        addChatMessage("assistant", aiResult.reply);
        return;
      }

      if (
        (aiResult.action === "create_event" || aiResult.action === "create_task") &&
        !googleConnected
      ) {
        setError(
          "Google account is not connected yet. Use the dashboard connect button first."
        );
        addChatMessage(
          "assistant",
          "I understand the request, but I need Google connected before I can create calendar events or tasks. Use the connect button, then send it again."
        );
        return;
      }

      const parsed = aiResult.parsed;
      const googleAccessToken = await getGoogleAccessToken();
      const shouldCreateTask =
        aiResult.action === "create_task" || mode === "task" || isTaskIntent(rawInput);
      const explicitNote = isExplicitNoteIntent(rawInput);
      const containsDateTime = hasDateTimeIntent(rawInput);

      const resolvedParsed: ParsedInput = shouldCreateTask
        ? parsed
        : aiResult.action === "create_note" || explicitNote || !containsDateTime
          ? {
              ...parsed,
              type: "note",
              title:
                parsed.title?.trim() || rawInput.replace(/^note:\s*/i, "").slice(0, 80),
              description: parsed.description?.trim() || rawInput,
              start_time: null,
              end_time: null,
              reminder_minutes: null,
              location: null
            }
          : parsed.type === "note" && containsDateTime
            ? offlineParseInput(rawInput)
              : parsed;

      if (aiResult.needsConfirmation || aiResult.confidence < 0.55) {
        addChatMessage("assistant", aiResult.reply);
        return;
      }

      if (shouldCreateTask) {
        await createTaskFromParsed(resolvedParsed, googleAccessToken, rawInput);
        setInput("");
        return;
      }

      if (resolvedParsed.type === "note") {
        await createNoteFromParsed(resolvedParsed, rawInput);
      } else {
        const conflictResult = await checkConflicts(
          resolvedParsed.start_time ?? "",
          resolvedParsed.end_time ?? ""
        );
        if (conflictResult.conflict) {
          const first = conflictResult.conflicts[0];
          const preview = first
            ? `${first.title}${first.start ? ` at ${formatDateTime(first.start)}` : ""}`
            : "another event";
          const suggestions = conflictResult.suggestedAlternates?.slice(0, 3) ?? [];
          setPendingConflict({
            parsed: resolvedParsed,
            rawInput,
            conflictPreview: preview,
            suggestions
          });
          addChatMessage("assistant", buildConflictReply(preview, suggestions));
          setLoading(false);
          return;
        }

        await createEventFromParsed(resolvedParsed, googleAccessToken, rawInput);
      }

      setInput("");
    } catch (captureError) {
      const msg =
        captureError instanceof Error ? captureError.message : "Unexpected error.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }

  async function handleComplete(id: string) {
    if (isLocalId(id)) {
      setEvents((prev) =>
        prev.map((event) =>
          event.id === id
            ? { ...event, status: "completed", completed_at: new Date().toISOString() }
          : event
        )
      );
      setTodaySchedule((prev) =>
        prev.map((item) =>
          item.localEventId === id || item.id === id
            ? { ...item, status: "completed" }
            : item
        )
      );
      return;
    }

    if (!navigator.onLine) {
      setError("You are offline. Reconnect to mark cloud events complete.");
      return;
    }

    const res = await fetch("/api/calendar-item/complete", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });

    if (!res.ok) {
      setError("Could not mark this event complete.");
      return;
    }

    setEvents((prev) =>
      prev.map((event) =>
        event.id === id
          ? {
              ...event,
              status: "completed",
              completed_at: new Date().toISOString()
            }
          : event
      )
    );
    setTodaySchedule((prev) =>
      prev.map((item) =>
        item.localEventId === id || item.id === id
          ? { ...item, status: "completed" }
          : item
      )
    );
    pushActivity("Marked event complete");
  }

  async function handleDeleteNote(id: string) {
    if (isLocalId(id)) {
      setNotes((prev) => prev.filter((note) => note.id !== id));
      removeOfflineLocalRecord(id, "note");
      pushActivity("Deleted offline note");
      return;
    }

    if (!navigator.onLine) {
      setError("You are offline. Reconnect to delete cloud notes.");
      return;
    }

    const res = await fetch("/api/note", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id })
    });

    if (!res.ok) {
      setError("Could not delete note.");
      return;
    }

    setNotes((prev) => prev.filter((note) => note.id !== id));
    pushActivity("Deleted note");
  }

  async function handleSendNoteAlert(id: string) {
    if (!proEnabled) {
      showUpgradeMessage("notification channels");
      return;
    }
    if (isLocalId(id)) {
      setError("Sync this offline note first, then send the alert.");
      return;
    }
    if (!navigator.onLine) {
      setError("You are offline. Reconnect to send note alerts.");
      return;
    }

    setError(null);
    setMessage(null);
    setSendingNoteId(id);
    try {
      const res = await fetch("/api/note/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not send note alert.");
      }
      setMessage("Note alert sent.");
      pushActivity("Sent note alert");
    } catch (notifyError) {
      setError(
        notifyError instanceof Error
          ? notifyError.message
          : "Could not send note alert."
      );
    } finally {
      setSendingNoteId(null);
    }
  }

  async function handleDeleteEvent(id: string) {
    if (isLocalId(id)) {
      setEvents((prev) => prev.filter((event) => event.id !== id));
      setTodaySchedule((prev) =>
        prev.filter((item) => item.localEventId !== id && item.id !== id)
      );
      removeOfflineLocalRecord(id, "event");
      pushActivity("Deleted offline event");
      return;
    }

    if (!navigator.onLine) {
      setError("You are offline. Reconnect to delete cloud events.");
      return;
    }

    const shouldDelete = window.confirm("Delete this event from EasyNote?");
    if (!shouldDelete) return;

    const deleteFromGoogle = window.confirm(
      "Also delete this event from Google Calendar?"
    );
    const googleAccessToken = deleteFromGoogle ? await getGoogleAccessToken() : null;

    const res = await fetch("/api/calendar-item", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        deleteFromGoogle,
        googleAccessToken
      })
    });

    if (!res.ok) {
      setError("Could not delete event.");
      return;
    }

    setEvents((prev) => prev.filter((event) => event.id !== id));
    setTodaySchedule((prev) =>
      prev.filter((item) => item.localEventId !== id && item.id !== id)
    );
    pushActivity("Deleted event");
  }

  useEffect(() => {
    if (!showTutorial) {
      setTutorialOpen(false);
      return;
    }

    const state = readTutorialState();
    if (!state || !state.active) {
      writeTutorialState({ active: true, phase: "dashboard", step: 0 });
      setTutorialOpen(true);
      setTutorialStep(0);
      return;
    }

    if (state.phase === "dashboard") {
      setTutorialOpen(true);
      setTutorialStep(Math.max(0, Math.min(state.step, tutorialSteps.length - 1)));
    } else {
      setTutorialOpen(false);
    }
  }, [showTutorial, tutorialSteps.length]);

  useEffect(() => {
    if (!tutorialOpen) return;
    const update = () => refreshTutorialRect();
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [refreshTutorialRect, tutorialOpen, tutorialStep]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function refreshEntitlement() {
      try {
        const response = await fetch("/api/billing/entitlement", { method: "GET" });
        const payload = await response.json();
        if (!response.ok || cancelled) return;
        if (payload.proEnabled) {
          setLiveProEnabled(true);
        }
      } catch {
        // Keep current state when entitlement check fails.
      }
    }

    if (!initialProEnabled) {
      void refreshEntitlement();
    }

    return () => {
      cancelled = true;
    };
  }, [initialProEnabled]);

  useEffect(() => {
    setIsOnline(navigator.onLine);
    setVoiceSupported(
      typeof window !== "undefined" &&
        Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition)
    );
    let deferredBootstrapTimer: number | null = null;
    if (navigator.onLine && googleConnected) {
      // Prioritize calendar fetch for immediate schedule rendering.
      void loadCalendars();
      // Defer non-critical calls to keep first paint responsive.
      deferredBootstrapTimer = window.setTimeout(() => {
        void loadTaskLists();
        void loadContacts();
        void loadWeeklyTasks();
      }, 250);
    }

    const offlineNotes = readJSON<NoteRow[]>(OFFLINE_NOTES_KEY, []);
    const offlineEvents = readJSON<CalendarItemRow[]>(OFFLINE_EVENTS_KEY, []);
    const pending = readJSON<PendingAction[]>(PENDING_ACTIONS_KEY, []);
    setPendingCount(pending.length);

    if (offlineNotes.length > 0) {
      setNotes((prev) => [...offlineNotes, ...prev.filter((n) => !isLocalId(n.id))].slice(0, 20));
    }
    if (offlineEvents.length > 0) {
      setEvents((prev) => [...offlineEvents, ...prev.filter((e) => !isLocalId(e.id))]);
    }

    const onOnline = () => {
      setIsOnline(true);
      if (googleConnected) {
        void loadCalendars();
        window.setTimeout(() => {
          void loadTaskLists();
          void loadContacts();
          void loadWeeklyTasks();
        }, 250);
      }
      void syncPendingActions();
    };
    const onOffline = () => setIsOnline(false);

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    if (navigator.onLine && pending.length > 0) {
      void syncPendingActions();
    }

    return () => {
      if (deferredBootstrapTimer !== null) {
        window.clearTimeout(deferredBootstrapTimer);
      }
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [googleConnected]);

  useEffect(() => {
    if (selectedCalendarId === "add_calendar") {
      window.location.href = "/settings";
      return;
    }

    if (selectedCalendarId === "all") {
      setSelectedCalendarName("All Calendars");
      return;
    }

    const selected = calendars.find((calendar) => calendar.id === selectedCalendarId);
    if (selected) {
      setSelectedCalendarName(selected.summary);
    }
  }, [calendars, selectedCalendarId]);

  useEffect(() => {
    const detectedTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detectedTimeZone && isValidBrowserTimeZone(detectedTimeZone)) {
      setSelectedTimeZone(detectedTimeZone);
    }
  }, []);

  useEffect(() => {
    setCurrentTimeMs(Date.now());
    const timer = window.setInterval(() => {
      setCurrentTimeMs(Date.now());
    }, 60_000);

    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!googleConnected || !navigator.onLine) return;
    void loadTodaySchedule(selectedCalendarId, selectedTimeZone);
  }, [googleConnected, selectedCalendarId, selectedTimeZone]);

  useEffect(() => {
    if (todaySchedule.length === 0 && localScheduleFallback.length > 0) {
      setTodaySchedule(localScheduleFallback);
    }
  }, [localScheduleFallback, todaySchedule.length]);

  const scheduleItems =
    todaySchedule.length === 0
      ? localScheduleFallback
      : [
          ...todaySchedule,
          ...localScheduleFallback.filter((local) => {
            if (!local.localEventId) return false;
            return !todaySchedule.some((item) => item.localEventId === local.localEventId);
          })
        ];

  const unresolvedPastToday = useMemo(() => {
    const nowMs = currentTimeMs;
    if (!nowMs) return [];
    return todayEvents
      .filter((event) => event.status !== "completed")
      .filter((event) => +new Date(event.start_time) < nowMs)
      .sort((a, b) => +new Date(a.start_time) - +new Date(b.start_time));
  }, [todayEvents, currentTimeMs]);

  const dashboardTasks = taskPreview.length > 0 ? taskPreview : rightTaskFallback;
  const weekStart = useMemo(() => startOfWeekMondayLocal(new Date()), []);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, index) => addDaysLocal(weekStart, index)),
    [weekStart]
  );
  const boardStartMinutes = BOARD_START_HOUR * 60;
  const boardTotalMinutes = (BOARD_END_HOUR - BOARD_START_HOUR + 1) * 60;

  const agendaItems = currentTimeMs
    ? scheduleItems
        .filter((item) => {
          const start = new Date(item.start).getTime();
          return Number.isFinite(start) && start >= currentTimeMs;
        })
        .sort((a, b) => +new Date(a.start) - +new Date(b.start))
        .slice(0, 4)
    : [];

  const meetingsTodayCount = scheduleItems.filter((item) => isSameNYDate(item.start)).length;
  const pendingTasksCount = dashboardTasks.length;

  const boardEventsByDay = (() => {
    const map = new Map<string, Array<{
      id: string;
      title: string;
      timeLabel: string;
      meta: string;
      top: number;
      height: number;
      tone: string;
    }>>();
    for (const day of weekDays) {
      map.set(dayKeyLocal(day), []);
    }

    for (const item of scheduleItems) {
      const startDate = new Date(item.start);
      if (Number.isNaN(startDate.getTime())) continue;
      const endDate = new Date(item.end ?? item.start);
      if (Number.isNaN(endDate.getTime())) continue;
      const key = dayKeyLocal(startDate);
      if (!map.has(key)) continue;

      const startMinutes = Math.max(boardStartMinutes, hourMinuteToMinutes(startDate));
      const endMinutes = Math.min(boardStartMinutes + boardTotalMinutes, hourMinuteToMinutes(endDate));
      const safeEndMinutes = Math.max(startMinutes + 15, endMinutes);

      const top = ((startMinutes - boardStartMinutes) / 60) * BOARD_HOUR_HEIGHT;
      const height = Math.max(
        BOARD_MIN_EVENT_HEIGHT,
        ((safeEndMinutes - startMinutes) / 60) * BOARD_HOUR_HEIGHT
      );

      const timeLabel = `${startDate.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit"
      })} - ${endDate.toLocaleTimeString("en-US", {
        hour: "numeric",
        minute: "2-digit"
      })}`;

      map.get(key)?.push({
        id: item.id,
        title: item.title,
        timeLabel,
        meta: item.location || "Google Meet",
        top,
        height,
        tone: pastelClassBySeed(item.id)
      });
    }

    for (const [key, value] of map) {
      value.sort((a, b) => a.top - b.top);
      map.set(key, value);
    }

    return map;
  })();
  const headerSummary = useMemo(() => {
    return new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: selectedTimeZone
    }).format(new Date());
  }, [selectedTimeZone]);
  const nextMeeting = agendaItems[0] ?? null;
  const nextMeetingInMinutes =
    nextMeeting && currentTimeMs
      ? Math.max(
          0,
          Math.round((new Date(nextMeeting.start).getTime() - currentTimeMs) / 60000)
        )
      : null;
  const totalDailyItems = Math.max(meetingsTodayCount + pendingTasksCount, 1);
  const completedDailyItems = Math.max(meetingsTodayCount - agendaItems.length, 0);
  const dailyProgress = Math.min(
    100,
    Math.max(0, Math.round((completedDailyItems / totalDailyItems) * 100))
  );
  const nowLine = useMemo(() => {
    if (!currentTimeMs) return null;
    const now = new Date(currentTimeMs);
    const dayIndex = weekDays.findIndex((day) => dayKeyLocal(day) === dayKeyLocal(now));
    if (dayIndex < 0) return null;

    const minutes = hourMinuteToMinutes(now);
    if (minutes < boardStartMinutes || minutes > boardStartMinutes + boardTotalMinutes) return null;

    const top = ((minutes - boardStartMinutes) / 60) * BOARD_HOUR_HEIGHT;
    const label = now.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return { dayIndex, top, label };
  }, [weekDays, boardStartMinutes, boardTotalMinutes, currentTimeMs]);

  const askEasyNotePanel = (
    <section ref={captureRef} className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card">
      <div className="flex items-center gap-2 text-indigo-600">
        <Sparkles className="h-5 w-5" />
        <p className="text-base font-medium text-slate-700">Ask EasyNote anything...</p>
      </div>

      <div className="mt-3 max-h-72 space-y-3 overflow-y-auto rounded-2xl border border-indigo-100 bg-slate-50/80 p-3">
        {chatMessages.map((chat) => (
          <div
            key={chat.id}
            className={`flex items-start gap-2 ${
              chat.role === "user" ? "justify-end" : "justify-start"
            }`}
          >
            {chat.role === "assistant" ? (
              <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
            ) : null}
            <div
              className={`max-w-[86%] rounded-2xl px-3 py-2 text-sm leading-6 shadow-sm ${
                chat.role === "user"
                  ? "rounded-tr-md bg-slate-900 text-white"
                  : "rounded-tl-md border border-indigo-100 bg-white text-slate-800"
              }`}
            >
              {chat.role === "assistant" ? (
                <p className="mb-0.5 text-xs font-semibold text-indigo-700">EasyNote</p>
              ) : null}
              <p>{chat.text}</p>
            </div>
          </div>
        ))}

        {pendingConflict ? (
          <div className="flex flex-wrap gap-2 pl-9">
            {pendingConflict.suggestions.map((slot) => (
              <button
                key={slot.startDateTime}
                type="button"
                disabled={loading || conflictResolving}
                onClick={() => void resolvePendingConflict("suggested", slot)}
                className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-indigo-700 shadow-sm ring-1 ring-indigo-100 disabled:opacity-60"
              >
                Use {formatDateTime(slot.startDateTime)}
              </button>
            ))}
            <button
              type="button"
              disabled={loading || conflictResolving}
              onClick={() => void resolvePendingConflict("create_anyway")}
              className="rounded-full bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-sm disabled:opacity-60"
            >
              Create anyway
            </button>
            <button
              type="button"
              disabled={loading || conflictResolving}
              onClick={() => void resolvePendingConflict("cancel")}
              className="rounded-full bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm ring-1 ring-slate-200 disabled:opacity-60"
            >
              Cancel
            </button>
          </div>
        ) : null}
      </div>

      <div className="mt-3 flex items-center gap-2">
        <input
          value={input}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              void handleCapture("auto");
            }
          }}
          placeholder="Type your request..."
          className="h-12 w-full rounded-xl border border-indigo-100 bg-slate-50 px-3 text-sm text-slate-800 outline-none focus:border-indigo-300"
        />
        <button
          onClick={startVoiceCapture}
          disabled={!googleConnected}
          title={proEnabled ? "Start voice input" : "Upgrade to Pro to use voice input"}
          aria-label={proEnabled ? "Start voice input" : "Voice input requires Pro"}
          className={`h-11 w-11 rounded-full border ${
            listening
              ? "border-rose-200 bg-rose-50 text-rose-600"
              : !proEnabled
                ? "border-slate-200 bg-slate-50 text-slate-400"
              : "border-indigo-100 bg-white text-indigo-600"
          }`}
        >
          <Mic className="mx-auto h-4 w-4" />
        </button>
        <button
          onClick={() => void handleCapture("auto")}
          disabled={loading || !googleConnected}
          className="h-11 w-11 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white disabled:opacity-60"
        >
          <SendHorizontal className="mx-auto h-4 w-4" />
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {[
          "Schedule a meeting",
          "Summarize my day",
          "Create a task",
          "Focus time",
          "Prepare notes"
        ].map((chip) => (
          <button
            key={chip}
            onClick={() => setInput(chip)}
            className="rounded-full border border-indigo-100 bg-white px-3 py-1.5 text-xs text-slate-700"
          >
            {chip}
          </button>
        ))}
      </div>

      {mentionSuggestions.length > 0 ? (
        <div className="mt-2 rounded-xl border border-indigo-100 bg-white p-2">
          <p className="mb-1 text-xs text-slate-500">Mention suggestions</p>
          <div className="flex flex-wrap gap-1.5">
            {mentionSuggestions.map((contact) => (
              <button
                key={contact.id}
                onClick={() => applyMentionSuggestion(contact.display_name)}
                className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-1 text-xs text-indigo-700"
              >
                @{contact.display_name}
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {message ?? voiceLiveText ?? (syncing ? "syncing" : null) ? (
        <p className="mt-2 rounded-xl bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
          {message ?? (voiceLiveText ? `Listening... ${voiceLiveText}` : "Syncing offline changes...")}
        </p>
      ) : null}
      {error ? (
        <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : null}
    </section>
  );

  return (
    <>
      <DashboardLayout
        sidebar={<Sidebar />}
        topBar={
          <TopBar
            displayName={displayName ?? firstName}
            timeZone={selectedTimeZone}
            searchQuery={searchQuery}
            onSearchQueryChange={setSearchQuery}
            onSearchSubmit={handleSearchSubmit}
            summaryText={headerSummary}
          />
        }
        main={
          <div className="space-y-3">
            {askEasyNotePanel}

            <section className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl border border-indigo-100 bg-slate-50 p-1 text-sm">
                  <button className="rounded-lg bg-indigo-600 px-3 py-1 text-white">Week</button>
                  <button className="rounded-lg px-3 py-1 text-slate-600">Day</button>
                  <button className="rounded-lg px-3 py-1 text-slate-600">Month</button>
                  <button className="rounded-lg px-3 py-1 text-slate-600">Agenda</button>
                </div>
                <div className="flex items-center gap-2">
                  <button className="rounded-lg border border-indigo-100 bg-white px-2 py-1.5 text-sm text-slate-700">
                    {"<"}
                  </button>
                  <button className="rounded-lg border border-indigo-100 bg-white px-2 py-1.5 text-sm text-slate-700">
                    {">"}
                  </button>
                  <button className="rounded-lg border border-indigo-100 bg-white px-3 py-1.5 text-sm text-slate-700">
                    Today
                  </button>
                  <p className="px-2 text-lg font-semibold text-slate-900">{shortRangeLabel(weekStart)}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button className="inline-flex items-center gap-1 rounded-lg border border-indigo-100 bg-white px-3 py-1.5 text-sm text-slate-700">
                    <Filter className="h-4 w-4" />
                    Filter
                  </button>
                  <button className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-1.5 text-sm font-medium text-white">
                    + Add Event
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div className="overflow-hidden rounded-xl border border-indigo-100">
                <div className="grid grid-cols-[72px_repeat(7,minmax(0,1fr))] border-b border-indigo-100 bg-white">
                  <div className="px-2 py-2 text-xs text-slate-400">GMT-04</div>
                  {weekDays.map((day) => (
                    <div key={`head-${day.toISOString()}`} className="px-2 py-2 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        {day.toLocaleDateString("en-US", { weekday: "short" })}
                      </p>
                      <p className="text-sm text-slate-500">{day.getDate()}</p>
                    </div>
                  ))}
                </div>

                <div className="relative grid grid-cols-[72px_repeat(7,minmax(0,1fr))] bg-white">
                  <div className="border-r border-indigo-100 bg-slate-50">
                    {BOARD_HOURS.map((hour) => (
                      <div
                        key={`time-${hour}`}
                        style={{ height: `${BOARD_HOUR_HEIGHT}px` }}
                        className="border-b border-indigo-100 px-2 py-1 text-xs text-slate-500"
                      >
                        {boardTimeLabel(hour)}
                      </div>
                    ))}
                  </div>

                  {weekDays.map((day) => {
                    const key = dayKeyLocal(day);
                    const dayEvents = boardEventsByDay.get(key) ?? [];
                    return (
                      <div key={key} className="relative border-r border-indigo-100 last:border-r-0">
                        {BOARD_HOURS.map((hour) => (
                          <div
                            key={`${key}-${hour}`}
                            style={{ height: `${BOARD_HOUR_HEIGHT}px` }}
                            className="border-b border-indigo-100"
                          />
                        ))}
                        {dayEvents.map((event) => (
                          <article
                            key={`${event.id}-${event.top}`}
                            className={`absolute left-1 right-1 rounded-xl border px-2 py-1 text-xs shadow-sm ${event.tone}`}
                            style={{ top: `${event.top}px`, height: `${event.height}px` }}
                          >
                            <p className="truncate font-semibold">{event.title}</p>
                            <p className="truncate opacity-90">{event.timeLabel}</p>
                            <p className="truncate opacity-70">{event.meta}</p>
                          </article>
                        ))}
                      </div>
                    );
                  })}

                  {nowLine ? (
                    <div
                      className="pointer-events-none absolute"
                      style={{
                        left: "72px",
                        right: 0,
                        top: `${nowLine.top}px`
                      }}
                    >
                      <div className="relative h-0.5 bg-rose-400">
                        <span className="absolute -left-14 -top-2.5 rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-medium text-white">
                          {nowLine.label}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </section>

          </div>
        }
        right={
          <div className="flex h-full min-h-0 flex-col gap-3">
            <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
              <div className="flex items-center gap-3">
                {avatarDataUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatarDataUrl}
                    alt="Profile"
                    className="h-10 w-10 rounded-full border border-indigo-100 object-cover"
                  />
                ) : (
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600 text-sm font-semibold text-white">
                    {(displayName ?? firstName).slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div>
                  <p className="text-sm text-slate-500">Good afternoon,</p>
                  <p className="text-xl font-semibold text-slate-900">{displayName ?? firstName}</p>
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
              <h3 className="text-lg font-semibold text-slate-900">Today Overview</h3>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <article className="rounded-xl bg-indigo-50 px-2 py-2 text-center">
                  <p className="text-2xl font-semibold text-indigo-700">{meetingsTodayCount}</p>
                  <p className="text-xs text-slate-500">Meetings</p>
                </article>
                <article className="rounded-xl bg-emerald-50 px-2 py-2 text-center">
                  <p className="text-2xl font-semibold text-emerald-700">{pendingTasksCount}</p>
                  <p className="text-xs text-slate-500">Tasks left</p>
                </article>
                <article className="rounded-xl bg-amber-50 px-2 py-2 text-center">
                  <p className="text-2xl font-semibold text-amber-700">{scheduleItems.length}</p>
                  <p className="text-xs text-slate-500">Events</p>
                </article>
              </div>
              <div className="mt-3">
                <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
                  <span>Daily progress</span>
                  <span>{dailyProgress}%</span>
                </div>
                <div className="h-2 rounded-full bg-slate-100">
                  <div
                    className="h-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600"
                    style={{ width: `${dailyProgress}%` }}
                  />
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-lg font-semibold text-slate-900">
                  <CalendarDays className="h-4 w-4 text-indigo-600" />
                  Next Meeting
                </h3>
                <span className="text-xs font-medium text-indigo-600">
                  {nextMeetingInMinutes === null ? "No meeting" : `in ${nextMeetingInMinutes} min`}
                </span>
              </div>
              {nextMeeting ? (
                <article className="rounded-xl border border-indigo-100 bg-slate-50 px-3 py-3">
                  <p className="text-lg font-semibold text-slate-900">{nextMeeting.title}</p>
                  <p className="mt-1 text-sm text-slate-500">{formatDateTime(nextMeeting.start)}</p>
                  <p className="text-sm text-slate-500">{nextMeeting.location || "Google Meet"}</p>
                  <button className="mt-3 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-2 text-sm font-medium text-white">
                    Join meeting
                  </button>
                </article>
              ) : (
                <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
                  No upcoming events for today.
                </p>
              )}
            </section>

            <section className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card">
              <div className="mb-2 flex items-center justify-between">
                <h3 className="inline-flex items-center gap-2 text-lg font-semibold text-slate-900">
                  <Sparkles className="h-4 w-4 text-amber-500" />
                  My Tasks
                </h3>
                <a href="/tasks" className="text-sm font-medium text-indigo-700">
                  View all
                </a>
              </div>
              <div className="space-y-2">
                {dashboardTasks.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">No tasks yet.</p>
                ) : (
                  dashboardTasks.slice(0, 4).map((task) => (
                    <article key={task.id} className="flex items-center justify-between rounded-xl border border-indigo-100 px-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">{task.title}</p>
                        <p className="text-xs text-slate-500">{task.dueLabel}</p>
                      </div>
                      <button
                        onClick={() => setInput(`Task: ${task.title}`)}
                        className="rounded-md border border-indigo-100 p-1.5 text-indigo-600"
                      >
                        <CheckSquare2 className="h-3.5 w-3.5" />
                      </button>
                    </article>
                  ))
                )}
              </div>
              <button
                onClick={() => setInput("Task: ")}
                className="mt-2 text-sm font-medium text-indigo-700"
              >
                + Add new task
              </button>
            </section>

            <section className="rounded-2xl border border-indigo-100 bg-white p-3 shadow-card">
              <h3 className="inline-flex items-center gap-2 text-lg font-semibold text-slate-900">
                <PencilLine className="h-4 w-4 text-amber-500" />
                Quick Note
              </h3>
              <textarea
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Write something quickly..."
                className="mt-3 h-20 w-full resize-none rounded-xl border border-indigo-100 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-indigo-300"
              />
              <div className="mt-2 flex items-center gap-2">
                <button
                  onClick={() => void handleCapture("auto")}
                  disabled={loading || !googleConnected}
                  className="rounded-lg border border-indigo-100 bg-white p-2 text-indigo-600"
                >
                  <PencilLine className="h-4 w-4" />
                </button>
                <button
                  onClick={startVoiceCapture}
                  disabled={!googleConnected}
                  title={proEnabled ? "Start voice input" : "Upgrade to Pro to use voice input"}
                  aria-label={proEnabled ? "Start voice input" : "Voice input requires Pro"}
                  className={`rounded-lg border p-2 ${
                    proEnabled
                      ? "border-indigo-100 bg-white text-indigo-600"
                      : "border-slate-200 bg-slate-50 text-slate-400"
                  }`}
                >
                  <Mic className="h-4 w-4" />
                </button>
              </div>
            </section>
          </div>
        }
      />

      {tutorialOpen && currentTutorialStep && tutorialRect ? (
        <>
          <div className="pointer-events-none fixed inset-0 z-40 bg-black/35" />
          <div
            className="pointer-events-none fixed z-50 rounded-xl border-2 border-sky-400 shadow-[0_0_0_9999px_rgba(2,6,23,0.35)]"
            style={{
              top: tutorialRect.top - 6,
              left: tutorialRect.left - 6,
              width: tutorialRect.width + 12,
              height: tutorialRect.height + 12
            }}
          />
          <div
            className="fixed z-[60] w-[92vw] max-w-80 rounded-2xl border border-sky-200 bg-white p-3 shadow-2xl sm:p-4"
            style={{
              top: Math.min(tutorialRect.bottom + 12, window.innerHeight - 220),
              left: Math.min(Math.max(8, tutorialRect.left), Math.max(8, window.innerWidth - 320))
            }}
          >
            <p className="text-xs font-medium uppercase tracking-wide text-sky-700">Guided Tutorial</p>
            <h3 className="mt-1 text-sm font-semibold text-slate-900">
              {firstName ? `${firstName}: ${currentTutorialStep.title}` : currentTutorialStep.title}
            </h3>
            <p className="mt-2 text-sm text-slate-700">{currentTutorialStep.description}</p>
            <p className="mt-2 text-xs text-slate-500">
              {tutorialStep + 1} of {tutorialSteps.length}
            </p>
            <div className="mt-3 flex items-center justify-between gap-2">
              <button
                onClick={() => void skipTutorial()}
                className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-600"
              >
                Skip tutorial
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => {
                    const previous = Math.max(0, tutorialStep - 1);
                    setTutorialStep(previous);
                    writeTutorialState({ active: true, phase: "dashboard", step: previous });
                  }}
                  disabled={tutorialStep === 0}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs text-slate-700 disabled:opacity-50"
                >
                  Back
                </button>
                <button
                  onClick={goToNextTutorialStep}
                  className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white"
                >
                  {tutorialStep === tutorialSteps.length - 1 ? "Finish" : "Next"}
                </button>
              </div>
            </div>
          </div>
        </>
      ) : null}
    </>
  );
}

