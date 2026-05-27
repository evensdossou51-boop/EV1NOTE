import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { getGoogleConnectionState } from "@/lib/google-connection";
import {
  buildRecipientMessage,
  resolveRecipientsFromText,
  storeItemRecipients
} from "@/lib/recipient-routing";
import type { ReminderChannel } from "@/lib/types";
import { ensureWorkspaceContext } from "@/lib/workspace";

const payloadSchema = z.object({
  title: z.string().min(1),
  content: z.string().min(1),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
  category: z.string().nullable().optional(),
  source_text: z.string().optional()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "create_note", maxRequests: 50, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        {
          error:
            "Google access is missing. Sign in with Google again and approve EasyNote permissions."
        },
        { status: 400 }
      );
    }

    const payload = payloadSchema.parse(await request.json());
    const workspaceContext = await ensureWorkspaceContext(supabase, user.id);
    const { data, error } = await supabase
      .from("notes")
      .insert({
        user_id: user.id,
        workspace_id: workspaceContext.activeWorkspaceId,
        title: payload.title,
        content: payload.content,
        priority: payload.priority,
        category: payload.category ?? null
      })
      .select("*")
      .single();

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
    const fullText = payload.source_text?.trim() || `${payload.title}\n${payload.content}`;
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
      const messageText = buildRecipientMessage({
        sourceType: "note",
        title: payload.title,
        details: payload.content
      });

      await storeItemRecipients({
        supabase,
        userId: user.id,
        workspaceId: workspaceContext.activeWorkspaceId,
        sourceType: "note",
        sourceId: data.id,
        sendMode: "immediate",
        reminderDueAt: new Date().toISOString(),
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
          .eq("source_type", "note")
          .eq("source_id", data.id);
      }
    }

    return NextResponse.json({
      note: data,
      recipientSummary: {
        queued: queuedRecipients,
        skipped: skippedRecipients,
        unresolvedMentions: recipientResolution.unresolvedMentions,
        preferredChannel: recipientResolution.preferredChannel
      }
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create note.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
