export type ItemType = "event" | "note";
export type Priority = "low" | "normal" | "high";
export type CalendarStatus = "pending" | "completed";
export type ReminderChannel = "google" | "whatsapp";
export type ReminderProvider = "twilio" | "dialog360";
export type ReminderStatus =
  | "pending"
  | "queued"
  | "sending"
  | "sent"
  | "delivered"
  | "failed"
  | "undelivered"
  | "skipped";

export interface ParsedInput {
  type: ItemType;
  title: string;
  description: string;
  start_time: string | null;
  end_time: string | null;
  reminder_minutes: number | null;
  location: string | null;
  priority: Priority;
  confidence: number;
  add_google_meet?: boolean;
}

export interface NoteRow {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  content: string;
  title: string;
  category: string | null;
  priority: Priority;
  created_at: string;
}

export interface CalendarItemRow {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  reminder_minutes: number;
  status: CalendarStatus;
  google_calendar_event_id: string | null;
  created_at: string;
  completed_at: string | null;
  reminder_channel: ReminderChannel;
  reminder_target: string | null;
  reminder_status: ReminderStatus;
  reminder_sent_at: string | null;
  reminder_error: string | null;
  reminder_attempt_count: number;
  reminder_next_retry_at: string | null;
  reminder_last_attempt_at: string | null;
  reminder_provider: ReminderProvider | null;
  reminder_external_id: string | null;
  twilio_message_sid: string | null;
  reminder_delivery_status_updated_at: string | null;
  google_calendar_id: string | null;
  recurrence_rule?: string | null;
}

export interface GoogleCalendarOption {
  id: string;
  summary: string;
  primary: boolean;
  accessRole: "owner" | "writer" | "reader" | "freeBusyReader";
  description?: string;
  backgroundColor?: string;
  foregroundColor?: string;
  timeZone?: string;
}

export type CommandType =
  | "meeting"
  | "task"
  | "note"
  | "reminder"
  | "whatsapp_message"
  | "email_task"
  | "document"
  | "sheet_entry";

export interface ParsedCommand {
  type: CommandType;
  title: string;
  date?: string;
  time?: string;
  duration?: string;
  attendees?: string[];
  reminderMinutes?: number;
  sendWhatsApp?: boolean;
  whatsappRecipient?: string;
  selectedCalendarId?: string;
  needsConfirmation?: boolean;
  message?: string;
}

export interface TaskItemRow {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  title: string;
  notes: string | null;
  due_at: string | null;
  status: "needsAction" | "completed";
  google_task_id: string | null;
  google_task_list_id: string | null;
  created_at: string;
  completed_at: string | null;
}

export interface NotificationSettingsRow {
  user_id: string;
  default_channel: ReminderChannel;
  whatsapp_number: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserProfileRow {
  user_id: string;
  first_name: string | null;
  last_name: string | null;
  phone_number: string | null;
  avatar_data_url: string | null;
  active_workspace_id?: string | null;
  onboarding_completed_at: string | null;
  dashboard_tutorial_completed_at: string | null;
  google_connected_at: string | null;
  google_account_email: string | null;
  created_at: string;
  updated_at: string;
}

export interface LegalDisclaimerAcceptanceRow {
  id: string;
  user_id: string;
  disclaimer_key: "billing_upgrade" | "billing_downgrade";
  disclaimer_version: string;
  disclaimer_text: string;
  context: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent: string | null;
  accepted_at: string;
  created_at: string;
}

export type RecipientSourceType = "calendar_item" | "task_item" | "note";
export type RecipientSendMode = "scheduled" | "immediate";

export interface UserContactRow {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  display_name: string;
  whatsapp_number: string | null;
  aliases: string[] | null;
  created_at: string;
  updated_at: string;
}

export interface ItemRecipientRow {
  id: string;
  user_id: string;
  workspace_id?: string | null;
  source_type: RecipientSourceType;
  source_id: string;
  display_name: string | null;
  mention_handle: string | null;
  channel: Exclude<ReminderChannel, "google">;
  phone_number: string;
  send_mode: RecipientSendMode;
  reminder_due_at: string;
  message_text: string;
  delivery_status: ReminderStatus;
  delivery_sent_at: string | null;
  delivery_error: string | null;
  attempt_count: number;
  next_retry_at: string | null;
  last_attempt_at: string | null;
  reminder_provider: ReminderProvider | null;
  reminder_external_id: string | null;
  twilio_message_sid: string | null;
  delivery_status_updated_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssistantWorkspaceRow {
  id: string;
  user_id: string;
  workspace_name: string;
  boss_name: string | null;
  boss_email: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}
