export const EASYNOTE_AI_CAPABILITIES = {
  activeExecution: [
    "Create Google Calendar events",
    "Create Google Calendar events with Google Meet links",
    "Check calendar conflicts and offer alternate times",
    "Create Google Tasks",
    "Create EasyNote notes",
    "Read Google Calendar summaries",
    "Read Google Tasks summaries",
    "Read Google Contacts for mentions",
    "Read Gmail inbox summaries",
    "Send Gmail messages after user confirmation",
    "Read Google Docs list",
    "Read Google Sheets list",
    "Create Google Docs",
    "Append text to Google Docs",
    "Append rows to Google Sheets",
    "Update exact Google Sheets ranges",
    "Create, update, and delete Google Contacts",
    "Archive, trash, delete, mark read, and mark unread Gmail messages",
    "Update and delete Google Tasks",
    "Create, update, and cancel Google Meet calendar events"
  ],
  confirmationRequired: [
    "Send Gmail",
    "Create or update calendar events",
    "Create or update Google Meet events",
    "Delete or cancel events",
    "Create or update tasks",
    "Modify contacts",
    "Modify Docs",
    "Modify Sheets"
  ],
  notYetImplemented: [
    "Formatting Google Docs content from chat",
    "Complex spreadsheet formula generation and validation",
    "Bulk destructive actions without explicit confirmation"
  ]
} as const;

export function easyNoteCapabilitiesForPrompt() {
  return [
    "Current EasyNote AI capabilities:",
    `Can execute: ${EASYNOTE_AI_CAPABILITIES.activeExecution.join("; ")}.`,
    `Must confirm before: ${EASYNOTE_AI_CAPABILITIES.confirmationRequired.join("; ")}.`,
    `Do not claim completion for unsupported actions. Not yet implemented: ${EASYNOTE_AI_CAPABILITIES.notYetImplemented.join("; ")}.`
  ].join(" ");
}
