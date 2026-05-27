import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { DEFAULT_REMINDER_MINUTES } from "@/lib/constants";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { createGoogleTask } from "@/lib/google-tasks";
import {
  buildRecipientMessage,
  resolveRecipientsFromText,
  storeItemRecipients
} from "@/lib/recipient-routing";
import { isMissingColumnError } from "@/lib/supabase-errors";
import type { ReminderChannel } from "@/lib/types";
import { ensureWorkspaceContext } from "@/lib/workspace";

const payloadSchema = z.object({
  title: z.string().min(1),
  notes: z.string().optional().nullable(),
  due_at: z.string().datetime().optional().nullable(),
  task_list_id: z.string().min(1).optional().nullable(),
  googleAccessToken: z.string().min(1).nullable().optional(),
  source_text: z.string().optional()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "create_task", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        {
          error:
            "Google Tasks access is missing. Sign in with Google again and approve EasyNote permissions."
        },
        { status: 400 }
      );
    }

    const payload = payloadSchema.parse(await request.json());
    const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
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
            "Google Tasks access is missing. Open Settings and reconnect Google once, then try again."
        },
        { status: 400 }
      );
    }

    const taskListId = payload.task_list_id ?? "@default";
    const task = await createGoogleTask(googleAccessToken, {
      taskListId,
      title: payload.title,
      notes: payload.notes ?? undefined,
      dueAt: payload.due_at ?? null
    });

    let insertRes = await supabase
      .from("task_items")
      .insert({
        user_id: user.id,
        workspace_id: workspaceContext.activeWorkspaceId,
        title: payload.title,
        notes: payload.notes ?? null,
        due_at: payload.due_at ?? null,
        status: task.status ?? "needsAction",
        google_task_id: task.id ?? null,
        google_task_list_id: taskListId
      })
      .select("*")
      .single();

    if (isMissingColumnError(insertRes.error, "task_items", "workspace_id")) {
      insertRes = await supabase
        .from("task_items")
        .insert({
          user_id: user.id,
          title: payload.title,
          notes: payload.notes ?? null,
          due_at: payload.due_at ?? null,
          status: task.status ?? "needsAction",
          google_task_id: task.id ?? null,
          google_task_list_id: taskListId
        })
        .select("*")
        .single();
    }

    const { data, error } = insertRes;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    const { data: notificationSettings } = await supabase
      .from("user_notification_settings")
      .select("default_channel")
      .eq("user_id", user.id)
      .maybeSingle();

    const defaultChannel: ReminderChannel =
      notificationSettings?.default_channel === "whatsapp" ? "whatsapp" : "google";
    const fullText = payload.source_text?.trim() || `${payload.title}\n${payload.notes ?? ""}`;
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
      const now = new Date();
      const dueAt = payload.due_at ? new Date(payload.due_at) : null;
      const reminderDueAt =
        dueAt && Number.isFinite(dueAt.getTime())
          ? new Date(dueAt.getTime() - DEFAULT_REMINDER_MINUTES * 60000)
          : now;
      const safeReminderDueAt =
        reminderDueAt.getTime() < now.getTime() ? now : reminderDueAt;

      const messageText = buildRecipientMessage({
        sourceType: "task_item",
        title: payload.title,
        details: payload.notes ?? null,
        dueAt: payload.due_at ?? null
      });

      await storeItemRecipients({
        supabase,
        userId: user.id,
        workspaceId: workspaceContext.activeWorkspaceId,
        sourceType: "task_item",
        sourceId: data.id,
        sendMode: dueAt ? "scheduled" : "immediate",
        reminderDueAt: safeReminderDueAt.toISOString(),
        messageText,
        targets: recipientResolution.targets
      });

      queuedRecipients = recipientResolution.targets.length;
      const billing = await getBillingSnapshot(supabase, user.id);
      if (!isProPlan(billing.planTier)) {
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
          .eq("source_type", "task_item")
          .eq("source_id", data.id);
      }
    }

    return NextResponse.json({
      taskItem: data,
      syncedToGoogleTasks: true,
      recipientSummary: {
        queued: queuedRecipients,
        skipped: skippedRecipients,
        unresolvedMentions: recipientResolution.unresolvedMentions,
        preferredChannel: recipientResolution.preferredChannel
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create task.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
