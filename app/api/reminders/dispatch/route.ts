import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { formatDateTime } from "@/lib/date";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  getDefaultMessagingProvider,
  sendReminderMessage,
  type MessagingProvider
} from "@/lib/notifications";
import type { CalendarItemRow, ItemRecipientRow } from "@/lib/types";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getRequestSecurityContext } from "@/lib/security-request";
import { logSecurityEvent } from "@/lib/security-audit";

const DISPATCH_BATCH_SIZE = 100;
const MAX_RETRY_ATTEMPTS = 5;
const RETRY_MINUTES = [1, 3, 10, 30, 120];

function hasProReminderAccess(row: { plan_tier?: string | null; phase?: string | null }) {
  if (row.plan_tier === "pro") return true;
  if (row.phase === "standard") return true;
  return false;
}

function isAuthorized(request: NextRequest): boolean {
  const authHeader = request.headers.get("authorization");
  const token =
    authHeader?.replace(/^Bearer\s+/i, "") ??
    request.nextUrl.searchParams.get("token");
  return Boolean(env.reminderCronSecret && token === env.reminderCronSecret);
}

function buildReminderText(item: CalendarItemRow): string {
  const timeText = formatDateTime(item.start_time);
  const locationText = item.location ? ` @ ${item.location}` : "";
  return `EasyNote reminder: ${item.title} at ${timeText}${locationText}`;
}

function buildStatusCallbackUrl(provider: MessagingProvider) {
  if (!env.appBaseUrl || !env.reminderWebhookSecret) return null;
  const url = new URL("/api/reminders/status", env.appBaseUrl);
  url.searchParams.set("token", env.reminderWebhookSecret);
  url.searchParams.set("provider", provider);
  return url.toString();
}

function parseDueAt(item: CalendarItemRow): number | null {
  const startMs = new Date(item.start_time).getTime();
  const reminderMinutes = Number(item.reminder_minutes ?? 0);
  if (!Number.isFinite(startMs) || !Number.isFinite(reminderMinutes)) return null;
  return startMs - reminderMinutes * 60000;
}

function nextRetryTime(attemptCountAfterFailure: number): string | null {
  if (attemptCountAfterFailure >= MAX_RETRY_ATTEMPTS) return null;
  const minutes =
    RETRY_MINUTES[Math.min(attemptCountAfterFailure - 1, RETRY_MINUTES.length - 1)];
  return new Date(Date.now() + minutes * 60000).toISOString();
}

export async function POST(request: NextRequest) {
  const requestContext = getRequestSecurityContext(request);
  const ipKey = requestContext.ipAddress ?? "unknown-ip";
  const rateLimit = await enforceRateLimit({
    identifier: `public:reminder_dispatch:${ipKey}`,
    maxRequests: 20,
    windowSeconds: 60
  });

  if (!rateLimit.allowed) {
    await logSecurityEvent({
      eventType: "reminder_dispatch_rate_limited",
      severity: "warning",
      message: "Reminder dispatch endpoint exceeded rate limit.",
      metadata: { resetAt: rateLimit.resetAt, count: rateLimit.count },
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      path: requestContext.path,
      method: requestContext.method
    });
    return NextResponse.json(
      { error: "Too many requests. Please wait and try again." },
      { status: 429 }
    );
  }

  if (!isAuthorized(request)) {
    await logSecurityEvent({
      eventType: "reminder_dispatch_unauthorized",
      severity: "warning",
      message: "Unauthorized reminder dispatch attempt.",
      metadata: {},
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      path: requestContext.path,
      method: requestContext.method
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const horizon = new Date(now.getTime() + 24 * 60 * 60 * 1000).toISOString();
  const defaultProvider = getDefaultMessagingProvider();

  const { data, error } = await supabase
    .from("calendar_items")
    .select("*")
    .in("reminder_channel", ["whatsapp"])
    .eq("status", "pending")
    .in("reminder_status", ["pending", "failed", "undelivered"])
    .lte("start_time", horizon)
    .order("start_time", { ascending: true })
    .limit(DISPATCH_BATCH_SIZE);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  const { data: recipientData, error: recipientError } = await supabase
    .from("item_recipients")
    .select("*")
    .in("channel", ["whatsapp"])
    .in("delivery_status", ["pending", "failed", "undelivered"])
    .lte("reminder_due_at", nowIso)
    .order("reminder_due_at", { ascending: true })
    .limit(DISPATCH_BATCH_SIZE);

  if (recipientError) {
    return NextResponse.json({ error: recipientError.message }, { status: 400 });
  }

  const rows = (data ?? []) as CalendarItemRow[];
  const recipientRows = (recipientData ?? []) as ItemRecipientRow[];
  const dueRows = rows.filter((item) => {
    const dueAt = parseDueAt(item);
    if (dueAt === null) return false;
    if (dueAt > now.getTime()) return false;
    const nextRetry = item.reminder_next_retry_at
      ? new Date(item.reminder_next_retry_at).getTime()
      : null;
    if (nextRetry && nextRetry > now.getTime()) return false;
    return item.reminder_attempt_count < MAX_RETRY_ATTEMPTS;
  });
  const dueRecipientRows = recipientRows.filter((item) => {
    const nextRetry = item.next_retry_at ? new Date(item.next_retry_at).getTime() : null;
    if (nextRetry && nextRetry > now.getTime()) return false;
    return item.attempt_count < MAX_RETRY_ATTEMPTS;
  });

  let sent = 0;
  let failed = 0;
  const userIds = Array.from(
    new Set(
      [...dueRows.map((item) => item.user_id), ...dueRecipientRows.map((item) => item.user_id)]
        .filter(Boolean)
    )
  );
  const proAccessMap = new Map<string, boolean>();

  if (userIds.length > 0) {
    const { data: billingRows } = await supabase
      .from("billing_subscriptions")
      .select("user_id,plan_tier,phase,updated_at,created_at")
      .in("user_id", userIds)
      .order("updated_at", { ascending: false })
      .order("created_at", { ascending: false });

    for (const row of billingRows ?? []) {
      const userId = row.user_id as string | null;
      if (!userId || proAccessMap.has(userId)) continue;
      proAccessMap.set(
        userId,
        hasProReminderAccess({
          plan_tier: (row as { plan_tier?: string | null }).plan_tier ?? null,
          phase: (row as { phase?: string | null }).phase ?? null
        })
      );
    }
  }

  for (const item of dueRows) {
    if (item.reminder_channel !== "whatsapp") {
      continue;
    }

    const userHasPro = proAccessMap.get(item.user_id) ?? false;
    if (!userHasPro) {
      await supabase
        .from("calendar_items")
        .update({
          reminder_status: "skipped",
          reminder_error: "Upgrade to Pro to use WhatsApp reminders.",
          reminder_next_retry_at: null
        })
        .eq("id", item.id);
      continue;
    }

    const attemptedAt = new Date().toISOString();
    const nextAttemptCount = item.reminder_attempt_count + 1;

    if (!item.reminder_target) {
      failed += 1;
      await supabase
        .from("calendar_items")
        .update({
          reminder_status: "failed",
          reminder_error: "Missing reminder target phone number.",
          reminder_attempt_count: MAX_RETRY_ATTEMPTS,
          reminder_last_attempt_at: attemptedAt,
          reminder_next_retry_at: null
        })
        .eq("id", item.id);
      continue;
    }

    try {
      const provider = item.reminder_provider ?? defaultProvider;
      const sendResult = await sendReminderMessage({
        provider,
        channel: item.reminder_channel,
        to: item.reminder_target,
        message: buildReminderText(item),
        statusCallbackUrl: provider === "twilio" ? buildStatusCallbackUrl(provider) : null
      });

      sent += 1;
      await supabase
        .from("calendar_items")
        .update({
          reminder_status: "queued",
          reminder_sent_at: attemptedAt,
          reminder_error: null,
          reminder_attempt_count: nextAttemptCount,
          reminder_last_attempt_at: attemptedAt,
          reminder_next_retry_at: null,
          reminder_provider: sendResult.provider,
          reminder_external_id: sendResult.externalId ?? item.reminder_external_id,
          twilio_message_sid:
            sendResult.provider === "twilio"
              ? sendResult.externalId ?? item.twilio_message_sid
              : item.twilio_message_sid,
          reminder_delivery_status_updated_at: attemptedAt
        })
        .eq("id", item.id);
    } catch (sendError) {
      failed += 1;
      const message =
        sendError instanceof Error ? sendError.message : "Reminder send failed.";
      const retryAt = nextRetryTime(nextAttemptCount);
      await supabase
        .from("calendar_items")
        .update({
          reminder_status: "failed",
          reminder_error: message,
          reminder_attempt_count: nextAttemptCount,
          reminder_last_attempt_at: attemptedAt,
          reminder_next_retry_at: retryAt
        })
        .eq("id", item.id);
    }
  }

  for (const recipient of dueRecipientRows) {
    if (recipient.channel !== "whatsapp") {
      continue;
    }

    const userHasPro = proAccessMap.get(recipient.user_id) ?? false;
    if (!userHasPro) {
      await supabase
        .from("item_recipients")
        .update({
          delivery_status: "skipped",
          delivery_error: "Upgrade to Pro to use WhatsApp reminders.",
          next_retry_at: null
        })
        .eq("id", recipient.id);
      continue;
    }

    const attemptedAt = new Date().toISOString();
    const nextAttemptCount = recipient.attempt_count + 1;

    if (!recipient.phone_number) {
      failed += 1;
      await supabase
        .from("item_recipients")
        .update({
          delivery_status: "failed",
          delivery_error: "Missing recipient phone number.",
          attempt_count: MAX_RETRY_ATTEMPTS,
          last_attempt_at: attemptedAt,
          next_retry_at: null
        })
        .eq("id", recipient.id);
      continue;
    }

    try {
      const provider = recipient.reminder_provider ?? defaultProvider;
      const sendResult = await sendReminderMessage({
        provider,
        channel: recipient.channel,
        to: recipient.phone_number,
        message: recipient.message_text,
        statusCallbackUrl: provider === "twilio" ? buildStatusCallbackUrl(provider) : null
      });

      sent += 1;
      await supabase
        .from("item_recipients")
        .update({
          delivery_status: "queued",
          delivery_sent_at: attemptedAt,
          delivery_error: null,
          attempt_count: nextAttemptCount,
          last_attempt_at: attemptedAt,
          next_retry_at: null,
          reminder_provider: sendResult.provider,
          reminder_external_id:
            sendResult.externalId ?? recipient.reminder_external_id,
          twilio_message_sid:
            sendResult.provider === "twilio"
              ? sendResult.externalId ?? recipient.twilio_message_sid
              : recipient.twilio_message_sid,
          delivery_status_updated_at: attemptedAt
        })
        .eq("id", recipient.id);
    } catch (sendError) {
      failed += 1;
      const message =
        sendError instanceof Error ? sendError.message : "Reminder send failed.";
      const retryAt = nextRetryTime(nextAttemptCount);
      await supabase
        .from("item_recipients")
        .update({
          delivery_status: "failed",
          delivery_error: message,
          attempt_count: nextAttemptCount,
          last_attempt_at: attemptedAt,
          next_retry_at: retryAt
        })
        .eq("id", recipient.id);
    }
  }

  return NextResponse.json({
    processed: dueRows.length + dueRecipientRows.length,
    processed_calendar_items: dueRows.length,
    processed_recipients: dueRecipientRows.length,
    sent,
    failed,
    remaining_candidates: rows.length - dueRows.length
  });
}
