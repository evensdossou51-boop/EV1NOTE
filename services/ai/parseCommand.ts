import type { ParsedCommand, ParsedInput } from "@/lib/types";

function inferCommandType(text: string, parsed: ParsedInput): ParsedCommand["type"] {
  const value = text.trim().toLowerCase();
  if (/^\s*task\s*:|^\s*task\s+|to[\s-]?do/.test(value)) return "task";
  if (/whatsapp|wa\b/.test(value)) return "whatsapp_message";
  if (/remind me|set reminder|reminder/.test(value)) return "reminder";
  if (/email/.test(value)) return "email_task";
  if (/sheet|spreadsheet/.test(value)) return "sheet_entry";
  if (/doc|document/.test(value)) return "document";
  if (parsed.type === "event") return "meeting";
  return "note";
}

export async function parseCommand(text: string, languageHint?: string) {
  const response = await fetch("/api/parse-input", {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      text,
      language_hint: languageHint
    })
  });
  const parsed = (await response.json()) as ParsedInput & { error?: string };
  if (!response.ok) {
    throw new Error(parsed.error ?? "Could not parse command.");
  }

  const commandType = inferCommandType(text, parsed);
  const command: ParsedCommand = {
    type: commandType,
    title: parsed.title,
    reminderMinutes: parsed.reminder_minutes ?? undefined,
    selectedCalendarId: undefined,
    needsConfirmation: false,
    message:
      commandType === "meeting"
        ? "Ready to create this meeting."
        : commandType === "task"
          ? "Ready to create this task."
          : "Ready to save this."
  };

  if (parsed.start_time) {
    const date = new Date(parsed.start_time);
    command.date = date.toISOString().slice(0, 10);
    command.time = date.toISOString().slice(11, 16);
  }

  return command;
}
