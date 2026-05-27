import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { DEFAULT_REMINDER_MINUTES } from "@/lib/constants";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { createGoogleCalendarEvent } from "@/lib/google-calendar";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getDefaultMessagingProvider, resolveReminderTarget } from "@/lib/notifications";
import {
  buildRecipientMessage,
  resolveRecipientsFromText,
  storeItemRecipients
} from "@/lib/recipient-routing";
import { isMissingColumnError } from "@/lib/supabase-errors";
import type { ReminderChannel } from "@/lib/types";
import { ensureWorkspaceContext } from "@/lib/workspace";

const payloadSchema = z.object({
  type: z.literal("event"),
  title: z.string().min(1),
  description: z.string().default(""),
  start_time: z.string().datetime(),
  end_time: z.string().datetime(),
  reminder_minutes: z.number().int().nullable().optional(),
  location: z.string().nullable().optional(),
  google_calendar_id: z.string().min(1).nullable().optional(),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  googleAccessToken: z.string().min(1).nullable().optional(),
  source_text: z.string().optional(),
  recurrence_rule: z.string().optional().nullable(),
  add_google_meet: z.boolean().optional().default(false)
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "create_calendar_item", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        {
          error:
            "Google Calendar access is missing. Sign in with Google again and approve EasyNote permissions."
        },
        { status: 400 }
      );
    }

    const payload = payloadSchema.parse(await request.json());
    const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
    const reminder = payload.reminder_minutes ?? DEFAULT_REMINDER_MINUTES;
    const billing = await getBillingSnapshot(supabase, user.id);
    const proEnabled = isProPlan(billing.planTier);

    const {
      data: { session }
    } = await supabase.auth.getSession();

    const googleAccessToken =
      payload.googleAccessToken ??
      session?.provider_token ??
      (await getStoredGoogleAccessToken(user.id));

    if (!googleAccessToken) {
      return NextResponse.json(
        {
          error:
            "Google Calendar access is missing. Open Settings and reconnect Google once, then try again."
        },
        { status: 400 }
      );
    }

    const { data: duplicateExisting } = await supabase
      .from("calendar_items")
      .select("*")
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceContext.activeWorkspaceId)
      .eq("title", payload.title)
      .eq("start_time", payload.start_time)
      .limit(1)
      .maybeSingle();

    if (duplicateExisting) {
      return NextResponse.json({
        calendarItem: duplicateExisting,
        syncedToGoogle: Boolean(duplicateExisting.google_calendar_event_id),
        duplicate: true,
        message: "Duplicate event prevented."
      });
    }

    const googleEvent = await createGoogleCalendarEvent(googleAccessToken, {
      title: payload.title,
      description: payload.description,
      location: payload.location ?? null,
      startTime: payload.start_time,
      endTime: payload.end_time,
      reminderMinutes: reminder,
      calendarId: payload.google_calendar_id ?? "primary",
      recurrenceRule: payload.recurrence_rule ?? null,
      addGoogleMeet: payload.add_google_meet
    });
    const googleEventId = googleEvent.id;

    const { data: notificationSettings } = await supabase
      .from("user_notification_settings")
      .select("default_channel,whatsapp_number")
      .eq("user_id", user.id)
      .maybeSingle();

    const sanitizedDefaultChannel: ReminderChannel =
      notificationSettings?.default_channel === "whatsapp" ? "whatsapp" : "google";
    const reminderChannel: ReminderChannel =
      proEnabled ? sanitizedDefaultChannel : "google";
    const reminderTarget = resolveReminderTarget(
      reminderChannel,
      notificationSettings?.whatsapp_number ?? null
    );
    const reminderProvider =
      reminderChannel === "google" ? null : getDefaultMessagingProvider();

    let insertRes = await supabase
      .from("calendar_items")
      .insert({
        user_id: user.id,
        workspace_id: workspaceContext.activeWorkspaceId,
        title: payload.title,
        description: payload.description,
        location: payload.location ?? null,
        start_time: payload.start_time,
        end_time: payload.end_time,
        reminder_minutes: reminder,
        recurrence_rule: payload.recurrence_rule ?? null,
        google_calendar_id: payload.google_calendar_id ?? "primary",
        google_calendar_event_id: googleEventId,
        reminder_channel: reminderChannel,
        reminder_target: reminderTarget,
        reminder_status: reminderChannel === "google" ? "skipped" : "pending",
        reminder_provider: reminderProvider,
        reminder_external_id: null,
        reminder_attempt_count: 0,
        reminder_next_retry_at: null,
        reminder_last_attempt_at: null,
        twilio_message_sid: null,
        reminder_delivery_status_updated_at: null
      })
      .select("*")
      .single();

    if (isMissingColumnError(insertRes.error, "calendar_items", "google_calendar_id")) {
      insertRes = await supabase
        .from("calendar_items")
        .insert({
          user_id: user.id,
          workspace_id: workspaceContext.activeWorkspaceId,
          title: payload.title,
          description: payload.description,
          location: payload.location ?? null,
          start_time: payload.start_time,
          end_time: payload.end_time,
          reminder_minutes: reminder,
          recurrence_rule: payload.recurrence_rule ?? null,
          google_calendar_event_id: googleEventId,
          reminder_channel: reminderChannel,
          reminder_target: reminderTarget,
          reminder_status: reminderChannel === "google" ? "skipped" : "pending",
          reminder_provider: reminderProvider,
          reminder_external_id: null,
          reminder_attempt_count: 0,
          reminder_next_retry_at: null,
          reminder_last_attempt_at: null,
          twilio_message_sid: null,
          reminder_delivery_status_updated_at: null
        })
        .select("*")
        .single();
    }

    if (isMissingColumnError(insertRes.error, "calendar_items", "recurrence_rule")) {
      insertRes = await supabase
        .from("calendar_items")
        .insert({
          user_id: user.id,
          workspace_id: workspaceContext.activeWorkspaceId,
          title: payload.title,
          description: payload.description,
          location: payload.location ?? null,
          start_time: payload.start_time,
          end_time: payload.end_time,
          reminder_minutes: reminder,
          google_calendar_id: payload.google_calendar_id ?? "primary",
          google_calendar_event_id: googleEventId,
          reminder_channel: reminderChannel,
          reminder_target: reminderTarget,
          reminder_status: reminderChannel === "google" ? "skipped" : "pending",
          reminder_provider: reminderProvider,
          reminder_external_id: null,
          reminder_attempt_count: 0,
          reminder_next_retry_at: null,
          reminder_last_attempt_at: null,
          twilio_message_sid: null,
          reminder_delivery_status_updated_at: null
        })
        .select("*")
        .single();
    }

    if (
      isMissingColumnError(insertRes.error, "calendar_items", "google_calendar_id") ||
      isMissingColumnError(insertRes.error, "calendar_items", "recurrence_rule")
    ) {
      insertRes = await supabase
        .from("calendar_items")
        .insert({
          user_id: user.id,
          workspace_id: workspaceContext.activeWorkspaceId,
          title: payload.title,
          description: payload.description,
          location: payload.location ?? null,
          start_time: payload.start_time,
          end_time: payload.end_time,
          reminder_minutes: reminder,
          google_calendar_event_id: googleEventId,
          reminder_channel: reminderChannel,
          reminder_target: reminderTarget,
          reminder_status: reminderChannel === "google" ? "skipped" : "pending",
          reminder_provider: reminderProvider,
          reminder_external_id: null,
          reminder_attempt_count: 0,
          reminder_next_retry_at: null,
          reminder_last_attempt_at: null,
          twilio_message_sid: null,
          reminder_delivery_status_updated_at: null
        })
        .select("*")
        .single();
    }

    const { data, error } = insertRes;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const defaultChannel: ReminderChannel = sanitizedDefaultChannel;
    const fullText = payload.source_text?.trim() || `${payload.title}\n${payload.description ?? ""}`;
    const recipientResolution = await resolveRecipientsFromText({
      supabase,
      userId: user.id,
      workspaceId: workspaceContext.activeWorkspaceId,
      text: fullText,
      defaultChannel
    });

    let queuedRecipients = 0;
    let skippedRecipients = 0;

    if (recipientResolution.targets.length > 0) {
      const reminderDue = new Date(
        new Date(payload.start_time).getTime() - reminder * 60000
      );
      const now = new Date();
      const safeReminderDue = reminderDue.getTime() < now.getTime() ? now : reminderDue;
      const messageText = buildRecipientMessage({
        sourceType: "calendar_item",
        title: payload.title,
        details: payload.description,
        dueAt: payload.start_time
      });

      await storeItemRecipients({
        supabase,
        userId: user.id,
        workspaceId: workspaceContext.activeWorkspaceId,
        sourceType: "calendar_item",
        sourceId: data.id,
        sendMode: "scheduled",
        reminderDueAt: safeReminderDue.toISOString(),
        messageText,
        targets: recipientResolution.targets
      });

      queuedRecipients = recipientResolution.targets.length;
      if (!proEnabled) {
        skippedRecipients = queuedRecipients;
        queuedRecipients = 0;
        await supabase
          .from("item_recipients")
          .update({
            delivery_status: "skipped",
            delivery_error: "Upgrade to Pro to use WhatsApp notifications.",
            next_retry_at: null,
            delivery_status_updated_at: new Date().toISOString()
          })
          .eq("user_id", user.id)
          .eq("source_type", "calendar_item")
          .eq("source_id", data.id);
      }
    }

    return NextResponse.json({
      calendarItem: data,
      syncedToGoogle: true,
      googleMeetLink: googleEvent.hangoutLink ?? null,
      googleEventLink: googleEvent.htmlLink ?? null,
      recipientSummary: {
        queued: queuedRecipients,
        skipped: skippedRecipients,
        unresolvedMentions: recipientResolution.unresolvedMentions,
        preferredChannel: recipientResolution.preferredChannel
      }
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create calendar item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
