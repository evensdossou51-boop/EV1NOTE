import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { normalizePhone } from "@/lib/notifications";
import type { ReminderChannel } from "@/lib/types";

const updateSchema = z.object({
  default_channel: z.enum(["google", "whatsapp"]),
  whatsapp_number: z.string().nullable().optional()
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "settings_notifications_get", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  const { data, error } = await supabase
    .from("user_notification_settings")
    .select("*")
    .eq("user_id", user.id)
    .maybeSingle();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  if (!data) {
    return NextResponse.json({
      settings: {
        user_id: user.id,
        default_channel: "google" as ReminderChannel,
        whatsapp_number: null
      }
    });
  }

  return NextResponse.json({ settings: data });
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "settings_notifications_post", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = updateSchema.parse(await request.json());
    const billing = await getBillingSnapshot(supabase, user.id);
    const proEnabled = isProPlan(billing.planTier);

    if (!proEnabled && payload.default_channel !== "google") {
      return NextResponse.json(
        { error: "Upgrade to Pro to use WhatsApp notifications." },
        { status: 403 }
      );
    }

    const whatsappNumber = normalizePhone(payload.whatsapp_number ?? null);

    if (payload.default_channel === "whatsapp" && !whatsappNumber) {
      return NextResponse.json(
        { error: "WhatsApp channel requires a valid WhatsApp number." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("user_notification_settings")
      .upsert(
        {
          user_id: user.id,
          default_channel: payload.default_channel,
          whatsapp_number: whatsappNumber,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ settings: data });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid notification settings payload.", details: error.issues },
        { status: 400 }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : "Could not save notification settings.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
