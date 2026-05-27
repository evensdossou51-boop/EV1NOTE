import OpenAI from "openai";
import { z } from "zod";
import {
  DEFAULT_EVENT_DURATION_MINUTES,
  DEFAULT_REMINDER_MINUTES,
  DEFAULT_TIMEZONE
} from "@/lib/constants";
import { easyNoteCapabilitiesForPrompt } from "@/lib/ai-capabilities";
import { assertRequiredEnv, env } from "@/lib/env";
import type { ParsedInput, Priority } from "@/lib/types";

const chatActionSchema = z.enum([
  "chat",
  "summarize_day",
  "create_note",
  "create_task",
  "create_event",
  "clarify"
]);

const parsedActionSchema = z.object({
  type: z.enum(["event", "note"]),
  title: z.string().min(1),
  description: z.string().default(""),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  reminder_minutes: z.number().int().nullable(),
  location: z.string().nullable(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  confidence: z.number().min(0).max(1).default(0.75),
  add_google_meet: z.boolean().default(false)
});

const easyNoteChatSchema = z.object({
  reply: z.string().min(1),
  action: chatActionSchema,
  parsed: parsedActionSchema.nullable(),
  needs_confirmation: z.boolean(),
  confidence: z.number().min(0).max(1)
});

export type EasyNoteChatAction = z.infer<typeof chatActionSchema>;

export interface EasyNoteChatMessage {
  role: "user" | "assistant";
  text: string;
}

export interface EasyNoteChatContext {
  timezone?: string;
  todayEvents?: Array<{
    title: string;
    start: string | null;
    end?: string | null;
  }>;
  tasks?: Array<{
    title: string;
    dueLabel?: string | null;
  }>;
}

export interface EasyNoteChatResult {
  reply: string;
  action: EasyNoteChatAction;
  parsed: ParsedInput | null;
  needsConfirmation: boolean;
  confidence: number;
  model: string;
}

function safeISO(value: string | null): string | null {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString();
}

function addMinutes(isoValue: string, minutes: number): string {
  const date = new Date(isoValue);
  date.setMinutes(date.getMinutes() + minutes);
  return date.toISOString();
}

function normalizeParsed(
  raw: z.infer<typeof parsedActionSchema> | null,
  action: EasyNoteChatAction,
  fallbackText: string
): ParsedInput | null {
  if (!raw) return null;

  const startISO = safeISO(raw.start_time);
  let endISO = safeISO(raw.end_time);
  let type = raw.type;

  if (action === "create_event") {
    type = "event";
    if (!startISO) return null;
    if (!endISO) endISO = addMinutes(startISO, DEFAULT_EVENT_DURATION_MINUTES);
  }

  if (action === "create_note" || action === "create_task") {
    type = "note";
  }

  const title = raw.title.trim() || fallbackText.trim().slice(0, 80) || "Untitled";
  const description = raw.description?.trim() || fallbackText.trim();

  return {
    type,
    title,
    description,
    start_time: action === "create_event" || action === "create_task" ? startISO : null,
    end_time: action === "create_event" ? endISO : null,
    reminder_minutes:
      action === "create_event" ? raw.reminder_minutes ?? DEFAULT_REMINDER_MINUTES : null,
    location: action === "create_event" ? raw.location : null,
    priority: (raw.priority ?? "normal") as Priority,
    confidence: raw.confidence ?? 0.75,
    add_google_meet: action === "create_event" ? raw.add_google_meet ?? false : false
  };
}

function systemPrompt() {
  return [
    "You are EasyNote, a business-oriented AI assistant inside a productivity app.",
    "The user expects a natural conversation and safe execution.",
    "Answer quickly, precisely, and directly.",
    "Keep replies short: 1-3 sentences maximum unless the user explicitly asks for detail.",
    "Prefer the best practical solution, not a long list of options.",
    "Use plain business language. No filler, no hype, no long explanations.",
    "Ask only one follow-up question when required to execute correctly.",
    easyNoteCapabilitiesForPrompt(),
    "Never say you changed Gmail, Contacts, Docs, Sheets, Tasks, Meet, or Calendar unless the backend action actually supports it and the app will execute it.",
    "For unsupported changes, say what is needed next in one short sentence.",
    "For risky changes, ask for confirmation first.",
    "Return only strict JSON using the provided schema.",
    "Choose action chat for general questions or help.",
    "Choose summarize_day when the user asks about their day, agenda, schedule, tasks, or workload.",
    "Choose create_event only when the user clearly asks to schedule something with a date or time.",
    "Set parsed.add_google_meet true when the user asks for a Google Meet link, meeting link, video call, virtual meeting, Zoom-like link, or online meeting.",
    "Choose create_task when the user asks for a task or to-do.",
    "Choose create_note when the user asks to save information without a clear due date/time.",
    "Choose clarify when required information is missing.",
    "Do not claim an item was created. The app will execute after your response.",
    `Use timezone ${DEFAULT_TIMEZONE} unless context provides another timezone.`,
    "When confirming an action, state exactly what will happen or what was understood."
  ].join(" ");
}

function userPrompt(params: {
  message: string;
  recentMessages: EasyNoteChatMessage[];
  context: EasyNoteChatContext;
}) {
  return JSON.stringify({
    current_iso_time: new Date().toISOString(),
    timezone: params.context.timezone ?? DEFAULT_TIMEZONE,
    user_message: params.message,
    recent_messages: params.recentMessages.slice(-8),
    dashboard_context: {
      today_events: params.context.todayEvents?.slice(0, 12) ?? [],
      tasks: params.context.tasks?.slice(0, 12) ?? []
    }
  });
}

async function createResponseWithModel(
  openai: OpenAI,
  model: string,
  params: {
    message: string;
    recentMessages: EasyNoteChatMessage[];
    context: EasyNoteChatContext;
  }
) {
  return openai.responses.create({
    model,
    input: [
      {
        role: "system",
        content: [{ type: "input_text", text: systemPrompt() }]
      },
      {
        role: "user",
        content: [{ type: "input_text", text: userPrompt(params) }]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "easy_note_chat_action",
        strict: true,
        schema: {
          type: "object",
          properties: {
            reply: { type: "string" },
            action: {
              type: "string",
              enum: [
                "chat",
                "summarize_day",
                "create_note",
                "create_task",
                "create_event",
                "clarify"
              ]
            },
            parsed: {
              anyOf: [
                {
                  type: "object",
                  properties: {
                    type: { type: "string", enum: ["event", "note"] },
                    title: { type: "string" },
                    description: { type: "string" },
                    start_time: { type: ["string", "null"] },
                    end_time: { type: ["string", "null"] },
                    reminder_minutes: { type: ["integer", "null"] },
                    location: { type: ["string", "null"] },
                    priority: { type: "string", enum: ["low", "normal", "high"] },
                    confidence: { type: "number", minimum: 0, maximum: 1 },
                    add_google_meet: { type: "boolean" }
                  },
                  required: [
                    "type",
                    "title",
                    "description",
                    "start_time",
                    "end_time",
                    "reminder_minutes",
                    "location",
                    "priority",
                    "confidence",
                    "add_google_meet"
                  ],
                  additionalProperties: false
                },
                { type: "null" }
              ]
            },
            needs_confirmation: { type: "boolean" },
            confidence: { type: "number", minimum: 0, maximum: 1 }
          },
          required: ["reply", "action", "parsed", "needs_confirmation", "confidence"],
          additionalProperties: false
        }
      }
    }
  });
}

export async function runEasyNoteChat(params: {
  message: string;
  recentMessages: EasyNoteChatMessage[];
  context: EasyNoteChatContext;
}): Promise<EasyNoteChatResult> {
  assertRequiredEnv(["openaiApiKey"]);
  const openai = new OpenAI({ apiKey: env.openaiApiKey });
  const preferredModel = env.openaiChatModel;
  let model = preferredModel;

  let response;
  try {
    response = await createResponseWithModel(openai, model, params);
  } catch (error) {
    if (preferredModel === "gpt-4o-mini") throw error;
    model = "gpt-4o-mini";
    response = await createResponseWithModel(openai, model, params);
  }

  const parsed = easyNoteChatSchema.parse(JSON.parse(response.output_text));
  return {
    reply: parsed.reply,
    action: parsed.action,
    parsed: normalizeParsed(parsed.parsed, parsed.action, params.message),
    needsConfirmation: parsed.needs_confirmation,
    confidence: parsed.confidence,
    model
  };
}
