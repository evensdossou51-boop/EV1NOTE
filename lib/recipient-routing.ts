import { normalizePhone, type SendReminderMessageParams } from "@/lib/notifications";
import type { ReminderChannel } from "@/lib/types";

export type RecipientSourceType = "calendar_item" | "task_item" | "note";
export type RecipientSendMode = "scheduled" | "immediate";

export interface ResolvedRecipientTarget {
  displayName: string | null;
  mentionHandle: string | null;
  channel: Exclude<ReminderChannel, "google">;
  phoneNumber: string;
}

interface ContactRow {
  display_name: string;
  whatsapp_number: string | null;
  aliases: string[] | null;
}

function normalizeNameKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function extractMentions(text: string) {
  const mentions = new Set<string>();
  const mentionRegex = /(^|[\s(])@([a-zA-Z][a-zA-Z0-9._-]{1,30}(?:\s+[a-zA-Z][a-zA-Z0-9._-]{1,30})?)/g;
  let match: RegExpExecArray | null;
  while ((match = mentionRegex.exec(text)) !== null) {
    const raw = match[2]?.trim();
    if (raw) mentions.add(raw);
  }
  return [...mentions];
}

function extractPhoneNumbers(text: string) {
  const phones = new Set<string>();
  const phoneRegex = /(?:\+?\d[\d\s().-]{7,}\d)/g;
  const matches = text.match(phoneRegex) ?? [];
  for (const candidate of matches) {
    const normalized = normalizePhone(candidate);
    if (normalized) phones.add(normalized);
  }
  return [...phones];
}

function inferPreferredChannel(
  text: string,
  defaultChannel: ReminderChannel
): Exclude<ReminderChannel, "google"> | null {
  const lower = text.toLowerCase();
  if (/\b(whatsapp|wa|text|text me|message me)\b/.test(lower)) {
    return "whatsapp";
  }
  if (defaultChannel === "whatsapp") return defaultChannel;
  return null;
}

function toUniqueTargets(targets: ResolvedRecipientTarget[]) {
  const dedupe = new Map<string, ResolvedRecipientTarget>();
  for (const target of targets) {
    const key = `${target.channel}:${target.phoneNumber}`;
    if (!dedupe.has(key)) {
      dedupe.set(key, target);
    }
  }
  return [...dedupe.values()];
}

export async function resolveRecipientsFromText(params: {
  supabase: any;
  userId: string;
  workspaceId?: string | null;
  text: string;
  defaultChannel: ReminderChannel;
}): Promise<{
  targets: ResolvedRecipientTarget[];
  unresolvedMentions: string[];
  preferredChannel: Exclude<ReminderChannel, "google"> | null;
}> {
  const text = params.text.trim();
  if (!text) {
    return { targets: [], unresolvedMentions: [], preferredChannel: null };
  }

  const preferredChannel = inferPreferredChannel(text, params.defaultChannel);
  if (!preferredChannel) {
    return { targets: [], unresolvedMentions: [], preferredChannel: null };
  }

  const mentions = extractMentions(text);
  const directPhones = extractPhoneNumbers(text);

  const targets: ResolvedRecipientTarget[] = directPhones.map((phone) => ({
    displayName: null,
    mentionHandle: null,
    channel: preferredChannel,
    phoneNumber: phone
  }));

  let contacts: ContactRow[] = [];
  if (mentions.length > 0) {
    try {
      const { data, error } = await params.supabase
        .from("user_contacts")
        .select("display_name,whatsapp_number,aliases,workspace_id")
        .eq("user_id", params.userId)
        .eq("workspace_id", params.workspaceId ?? null);
      if (!error) {
        contacts = (data ?? []) as ContactRow[];
      }
    } catch {
      contacts = [];
    }
  }

  const unresolvedMentions: string[] = [];
  for (const mention of mentions) {
    const mentionKey = normalizeNameKey(mention);
    const found = contacts.find((contact) => {
      const displayMatch = normalizeNameKey(contact.display_name) === mentionKey;
      if (displayMatch) return true;
      return (contact.aliases ?? []).some((alias) => normalizeNameKey(alias) === mentionKey);
    });

    if (!found) {
      unresolvedMentions.push(mention);
      continue;
    }

    const chosenPhone = normalizePhone(found.whatsapp_number);
    if (!chosenPhone) {
      unresolvedMentions.push(mention);
      continue;
    }

    targets.push({
      displayName: found.display_name,
      mentionHandle: mention,
      channel: "whatsapp",
      phoneNumber: chosenPhone
    });
  }

  return {
    targets: toUniqueTargets(targets),
    unresolvedMentions,
    preferredChannel
  };
}

export async function storeItemRecipients(params: {
  supabase: any;
  userId: string;
  workspaceId?: string | null;
  sourceType: RecipientSourceType;
  sourceId: string;
  sendMode: RecipientSendMode;
  reminderDueAt: string;
  messageText: string;
  targets: ResolvedRecipientTarget[];
}) {
  if (params.targets.length === 0) return { inserted: 0 };

  const rows = params.targets.map((target) => ({
    user_id: params.userId,
    workspace_id: params.workspaceId ?? null,
    source_type: params.sourceType,
    source_id: params.sourceId,
    display_name: target.displayName,
    mention_handle: target.mentionHandle,
    channel: target.channel,
    phone_number: target.phoneNumber,
    send_mode: params.sendMode,
    reminder_due_at: params.reminderDueAt,
    message_text: params.messageText,
    delivery_status: "pending",
    attempt_count: 0
  }));

  const { error } = await params.supabase
    .from("item_recipients")
    .upsert(rows, {
      onConflict: "user_id,source_type,source_id,phone_number,channel,send_mode"
    });

  if (error) {
    throw new Error(error.message);
  }

  return { inserted: rows.length };
}

export function buildRecipientMessage(params: {
  sourceType: RecipientSourceType;
  title: string;
  details?: string | null;
  dueAt?: string | null;
}) {
  if (params.sourceType === "note") {
    return `EasyNote note: ${params.title}${params.details ? `\n${params.details}` : ""}`;
  }
  if (params.sourceType === "task_item") {
    return `EasyNote task: ${params.title}${
      params.dueAt ? `\nDue: ${new Date(params.dueAt).toLocaleString("en-US")}` : ""
    }${params.details ? `\n${params.details}` : ""}`;
  }
  return `EasyNote reminder: ${params.title}${
    params.dueAt ? ` at ${new Date(params.dueAt).toLocaleString("en-US")}` : ""
  }${params.details ? `\n${params.details}` : ""}`;
}

export function toSendMessagePayload(target: ResolvedRecipientTarget, message: string) {
  return {
    channel: target.channel,
    to: target.phoneNumber,
    message
  } satisfies Pick<SendReminderMessageParams, "channel" | "to" | "message">;
}
