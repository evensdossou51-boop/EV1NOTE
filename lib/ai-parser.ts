import OpenAI from "openai";
import { z } from "zod";
import {
  DEFAULT_EVENT_DURATION_MINUTES,
  DEFAULT_REMINDER_MINUTES,
  DEFAULT_TIMEZONE
} from "@/lib/constants";
import { assertRequiredEnv, env } from "@/lib/env";
import type { ParsedInput } from "@/lib/types";

const parserSchema = z.object({
  type: z.enum(["event", "note"]),
  title: z.string().min(1),
  description: z.string().default(""),
  start_time: z.string().nullable(),
  end_time: z.string().nullable(),
  reminder_minutes: z.number().int().nullable(),
  location: z.string().nullable(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  confidence: z.number().min(0).max(1).default(0.7)
});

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

export async function parseNaturalInput(
  rawText: string,
  languageHint?: string
): Promise<ParsedInput> {
  assertRequiredEnv(["openaiApiKey"]);
  const openai = new OpenAI({ apiKey: env.openaiApiKey });
  const now = new Date().toISOString();
  const normalizedLanguageHint = languageHint?.trim().toLowerCase() || "auto";

  const response = await openai.responses.create({
    model: "gpt-4o-mini",
    input: [
      {
        role: "system",
        content: [
          {
            type: "input_text",
            text:
              "You parse productivity inputs into strict JSON for EasyNote. " +
              "Classify as event if user clearly includes date/time. " +
              "Classify as note if user starts with 'note:' OR no clear date/time. " +
              "If event has start but no end, leave end_time null. " +
              "Use timezone America/New_York and include timezone info in datetime strings. " +
              "Interpret the user's language using language hint when provided."
          }
        ]
      },
      {
        role: "user",
        content: [
          {
            type: "input_text",
            text:
              `Current ISO time: ${now}\nTimezone: ${DEFAULT_TIMEZONE}\n` +
              `Language hint: ${normalizedLanguageHint}\nInput: ${rawText}`
          }
        ]
      }
    ],
    text: {
      format: {
        type: "json_schema",
        name: "easy_note_parse",
        strict: true,
        schema: {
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
            confidence: { type: "number", minimum: 0, maximum: 1 }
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
            "confidence"
          ],
          additionalProperties: false
        }
      }
    }
  });

  const jsonText = response.output_text;
  const parsed = parserSchema.parse(JSON.parse(jsonText));

  const startsWithNote = rawText.trim().toLowerCase().startsWith("note:");
  let finalType = parsed.type;
  if (startsWithNote) finalType = "note";

  const startISO = safeISO(parsed.start_time);
  let endISO = safeISO(parsed.end_time);

  if (finalType === "event" && !startISO) {
    finalType = "note";
  }

  if (finalType === "event" && startISO && !endISO) {
    endISO = addMinutes(startISO, DEFAULT_EVENT_DURATION_MINUTES);
  }

  const title = parsed.title.trim() || rawText.trim().slice(0, 80);
  const description = parsed.description?.trim() || rawText.trim();

  return {
    type: finalType,
    title,
    description,
    start_time: finalType === "event" ? startISO : null,
    end_time: finalType === "event" ? endISO : null,
    reminder_minutes:
      finalType === "event"
        ? parsed.reminder_minutes ?? DEFAULT_REMINDER_MINUTES
        : null,
    location: finalType === "event" ? parsed.location : null,
    priority: parsed.priority ?? "normal",
    confidence: parsed.confidence ?? 0.7,
    add_google_meet: false
  };
}
