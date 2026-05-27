import { NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import type { MessagingProvider } from "@/lib/notifications";
import type { ReminderStatus } from "@/lib/types";
import { createHmac, timingSafeEqual } from "node:crypto";
import { enforceRateLimit } from "@/lib/rate-limit";
import { getRequestSecurityContext } from "@/lib/security-request";
import { logSecurityEvent } from "@/lib/security-audit";

const MAX_RETRY_ATTEMPTS = 5;
const RETRY_MINUTES = [1, 3, 10, 30, 120];
export const runtime = "nodejs";

function isAuthorized(request: NextRequest): boolean {
  const token =
    request.nextUrl.searchParams.get("token") ??
    request.headers.get("x-reminder-webhook-secret");
  return Boolean(env.reminderWebhookSecret && token === env.reminderWebhookSecret);
}

function normalizeTwilioStatus(value: string | null): ReminderStatus | null {
  if (!value) return null;
  const status = value.toLowerCase();
  if (
    status === "queued" ||
    status === "sending" ||
    status === "sent" ||
    status === "delivered" ||
    status === "failed" ||
    status === "undelivered"
  ) {
    return status;
  }
  return null;
}

function resolveProvider(request: NextRequest): MessagingProvider {
  const raw = request.nextUrl.searchParams.get("provider");
  return raw === "dialog360" ? "dialog360" : "twilio";
}

function constantTimeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

function buildTwilioValidationUrl(request: NextRequest): string {
  // Twilio signature validation must use the exact callback URL that received the request.
  return request.url;
}

function isValidTwilioSignature(
  request: NextRequest,
  formValues: Record<string, string>
): boolean {
  const signature = request.headers.get("x-twilio-signature");
  if (!signature || !env.twilioAuthToken) return false;

  const url = buildTwilioValidationUrl(request);
  const sorted = Object.keys(formValues)
    .sort()
    .reduce((acc, key) => `${acc}${key}${formValues[key] ?? ""}`, url);

  const expected = createHmac("sha1", env.twilioAuthToken)
    .update(sorted, "utf8")
    .digest("base64");

  return constantTimeEqual(expected, signature);
}

function nextRetryTime(attemptCount: number): string | null {
  if (attemptCount >= MAX_RETRY_ATTEMPTS) return null;
  const minutes = RETRY_MINUTES[Math.min(attemptCount - 1, RETRY_MINUTES.length - 1)];
  return new Date(Date.now() + minutes * 60000).toISOString();
}

export async function POST(request: NextRequest) {
  const requestContext = getRequestSecurityContext(request);
  const ipKey = requestContext.ipAddress ?? "unknown-ip";
  const rateLimit = await enforceRateLimit({
    identifier: `public:reminder_status:${ipKey}`,
    maxRequests: 120,
    windowSeconds: 60
  });

  if (!rateLimit.allowed) {
    await logSecurityEvent({
      eventType: "reminder_status_rate_limited",
      severity: "warning",
      message: "Reminder status webhook exceeded rate limit.",
      metadata: { resetAt: rateLimit.resetAt, count: rateLimit.count },
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      path: requestContext.path,
      method: requestContext.method
    });
    return NextResponse.json(
      { error: "Too many webhook requests." },
      { status: 429 }
    );
  }

  if (!isAuthorized(request)) {
    await logSecurityEvent({
      eventType: "reminder_status_unauthorized",
      severity: "warning",
      message: "Unauthorized reminder status webhook attempt.",
      metadata: {},
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
      path: requestContext.path,
      method: requestContext.method
    });
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const provider = resolveProvider(request);
  const form = await request.formData();
  const formValues: Record<string, string> = {};
  for (const [key, value] of form.entries()) {
    formValues[key] = String(value ?? "");
  }

  if (provider === "twilio") {
    const validSignature = isValidTwilioSignature(request, formValues);
    if (!validSignature) {
      await logSecurityEvent({
        eventType: "twilio_signature_invalid",
        severity: "warning",
        message: "Twilio webhook signature validation failed.",
        metadata: {},
        ipAddress: requestContext.ipAddress,
        userAgent: requestContext.userAgent,
        path: requestContext.path,
        method: requestContext.method
      });
      return NextResponse.json({ error: "Invalid Twilio signature." }, { status: 401 });
    }
  }

  const messageSid =
    provider === "twilio"
      ? String(formValues.MessageSid ?? "")
      : String(formValues.message_id ?? "");
  const messageStatus =
    provider === "twilio"
      ? normalizeTwilioStatus(String(formValues.MessageStatus ?? ""))
      : normalizeTwilioStatus(String(formValues.status ?? ""));
  const errorCode = formValues.ErrorCode ?? null;
  const errorMessage = formValues.ErrorMessage ?? null;

  if (!messageSid || !messageStatus) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const supabase = createAdminClient();
  const existingQuery = supabase
    .from("calendar_items")
    .select("id,reminder_attempt_count,reminder_status")
    .eq("reminder_external_id", messageSid)
    .eq("reminder_provider", provider)
    .maybeSingle();
  let { data: existing } = await existingQuery;

  if (!existing && provider === "twilio") {
    const fallback = await supabase
      .from("calendar_items")
      .select("id,reminder_attempt_count,reminder_status")
      .eq("twilio_message_sid", messageSid)
      .maybeSingle();
    existing = fallback.data;
  }

  const recipientQuery = supabase
    .from("item_recipients")
    .select("id,attempt_count,delivery_status")
    .eq("reminder_external_id", messageSid)
    .eq("reminder_provider", provider)
    .maybeSingle();
  let { data: recipient } = await recipientQuery;

  if (!recipient && provider === "twilio") {
    const fallbackRecipient = await supabase
      .from("item_recipients")
      .select("id,attempt_count,delivery_status")
      .eq("twilio_message_sid", messageSid)
      .maybeSingle();
    recipient = fallbackRecipient.data;
  }

  if (!existing && !recipient) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  const now = new Date().toISOString();
  const errorText =
    messageStatus === "failed" || messageStatus === "undelivered"
      ? [errorCode, errorMessage].filter(Boolean).join(" - ") || "Delivery failed."
      : null;

  let retryScheduled = false;

  if (existing) {
    const shouldRetry = messageStatus === "failed" || messageStatus === "undelivered";
    const retryAt = shouldRetry ? nextRetryTime(existing.reminder_attempt_count) : null;
    retryScheduled = retryScheduled || Boolean(retryAt);

    await supabase
      .from("calendar_items")
      .update({
        reminder_status: messageStatus,
        reminder_error: errorText,
        reminder_delivery_status_updated_at: now,
        reminder_sent_at:
          messageStatus === "sent" || messageStatus === "delivered" ? now : undefined,
        reminder_next_retry_at: retryAt
      })
      .eq("id", existing.id);
  }

  if (recipient) {
    const shouldRetry = messageStatus === "failed" || messageStatus === "undelivered";
    const retryAt = shouldRetry ? nextRetryTime(recipient.attempt_count) : null;
    retryScheduled = retryScheduled || Boolean(retryAt);
    await supabase
      .from("item_recipients")
      .update({
        delivery_status: messageStatus,
        delivery_error: errorText,
        delivery_status_updated_at: now,
        delivery_sent_at:
          messageStatus === "sent" || messageStatus === "delivered" ? now : undefined,
        next_retry_at: retryAt
      })
      .eq("id", recipient.id);
  }

  return NextResponse.json({
    ok: true,
    messageSid,
    messageStatus,
    retry_scheduled: retryScheduled
  });
}
