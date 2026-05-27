import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";

const payloadSchema = z.object({
  kind: z.enum(["calendar_item", "recipient"]),
  id: z.string().uuid()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "reminder_resend", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());
    const billing = await getBillingSnapshot(supabase, user.id);
    if (!isProPlan(billing.planTier)) {
      return NextResponse.json(
        { error: "Upgrade to Pro to resend WhatsApp reminders." },
        { status: 403 }
      );
    }

    if (payload.kind === "calendar_item") {
      const { error } = await supabase
        .from("calendar_items")
        .update({
          reminder_status: "pending",
          reminder_error: null,
          reminder_next_retry_at: new Date().toISOString(),
          reminder_delivery_status_updated_at: new Date().toISOString()
        })
        .eq("id", payload.id)
        .eq("user_id", user.id)
        .in("reminder_channel", ["whatsapp"]);

      if (error) return NextResponse.json({ error: error.message }, { status: 400 });
      return NextResponse.json({ ok: true });
    }

    const { error } = await supabase
      .from("item_recipients")
      .update({
        delivery_status: "pending",
        delivery_error: null,
        next_retry_at: new Date().toISOString(),
        delivery_status_updated_at: new Date().toISOString()
      })
      .eq("id", payload.id)
      .eq("user_id", user.id);

    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not queue resend.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
