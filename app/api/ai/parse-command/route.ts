import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseNaturalInput } from "@/lib/ai-parser";
import { getUserOrError } from "@/lib/auth";
import type { ParsedCommand, ParsedInput } from "@/lib/types";

const payloadSchema = z.object({
  text: z.string().min(1),
  language_hint: z.string().trim().min(2).max(16).optional()
});

function inferType(text: string, parsed: ParsedInput): ParsedCommand["type"] {
  const lower = text.toLowerCase();
  if (/^\s*task\s*:|^\s*task\s+|to[\s-]?do/.test(lower)) return "task";
  if (/whatsapp|wa\b/.test(lower)) return "whatsapp_message";
  if (/remind me|set reminder|reminder/.test(lower)) return "reminder";
  if (/email/.test(lower)) return "email_task";
  if (/sheet|spreadsheet/.test(lower)) return "sheet_entry";
  if (/doc|document/.test(lower)) return "document";
  return parsed.type === "event" ? "meeting" : "note";
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "parse_command", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;

  try {
    const payload = payloadSchema.parse(await request.json());
    const parsed = await parseNaturalInput(payload.text, payload.language_hint);
    const type = inferType(payload.text, parsed);
    const command: ParsedCommand = {
      type,
      title: parsed.title,
      date: parsed.start_time ? parsed.start_time.slice(0, 10) : undefined,
      time: parsed.start_time ? parsed.start_time.slice(11, 16) : undefined,
      duration:
        parsed.start_time && parsed.end_time
          ? `${Math.max(
              0,
              Math.round(
                (new Date(parsed.end_time).getTime() -
                  new Date(parsed.start_time).getTime()) /
                  60000
              )
            )}m`
          : undefined,
      reminderMinutes: parsed.reminder_minutes ?? undefined,
      selectedCalendarId: undefined,
      needsConfirmation: false,
      message:
        type === "meeting"
          ? "Meeting parsed."
          : type === "task"
            ? "Task parsed."
            : "Command parsed."
    };

    return NextResponse.json(command);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Parsing failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
