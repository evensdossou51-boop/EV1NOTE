import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { resolveReminderTarget, sendReminderMessage } from "@/lib/notifications";
import type { ReminderChannel } from "@/lib/types";

const payloadSchema = z.object({
  id: z.string().uuid()
});

function buildNoteMessage(title: string, content: string) {
  const safeTitle = title.trim() || "Quick Note";
  const safeContent = content.trim();
  return `EasyNote note: ${safeTitle}${safeContent ? `\n${safeContent}` : ""}`;
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "note_notify", maxRequests: 20, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());
    const billing = await getBillingSnapshot(supabase, user.id);
    if (!isProPlan(billing.planTier)) {
      return NextResponse.json(
        { error: "Upgrade to Pro to use notification channels." },
        { status: 403 }
      );
    }

    const { data: note, error: noteError } = await supabase
      .from("notes")
      .select("id,title,content,user_id")
      .eq("id", payload.id)
      .eq("user_id", user.id)
      .single();

    if (noteError || !note) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    const { data: settings } = await supabase
      .from("user_notification_settings")
      .select("default_channel,whatsapp_number")
      .eq("user_id", user.id)
      .maybeSingle();

    const channel: ReminderChannel =
      settings?.default_channel === "whatsapp" ? "whatsapp" : "google";
    if (channel === "google") {
      return NextResponse.json(
        {
          error:
            "Your default channel is Google. Switch to WhatsApp in Settings to send note alerts."
        },
        { status: 400 }
      );
    }

    const target = resolveReminderTarget(
      channel,
      settings?.whatsapp_number ?? null
    );
    if (!target) {
      return NextResponse.json(
        {
          error: "WhatsApp number is missing in Settings."
        },
        { status: 400 }
      );
    }

    const result = await sendReminderMessage({
      channel,
      to: target,
      message: buildNoteMessage(note.title, note.content)
    });

    return NextResponse.json({
      ok: true,
      provider: result.provider,
      channel,
      target,
      reminder_external_id: result.externalId ?? null,
      twilio_message_sid: result.provider === "twilio" ? result.externalId ?? null : null
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid note notification payload.", details: error.issues },
        { status: 400 }
      );
    }
    const message =
      error instanceof Error ? error.message : "Could not send note alert.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
