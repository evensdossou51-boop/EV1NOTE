import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getBillingSnapshot, isProPlan } from "@/lib/billing";
import { sendMessage } from "@/services/messaging/sendMessage";

const payloadSchema = z.object({
  provider: z.enum(["twilio", "dialog360"]).optional(),
  channel: z.enum(["whatsapp"]),
  to: z.string().min(8),
  message: z.string().min(1),
  templateName: z.string().optional(),
  variables: z.record(z.union([z.string(), z.number(), z.boolean(), z.null()])).optional()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "messaging_send", maxRequests: 20, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const billing = await getBillingSnapshot(supabase, user.id);
    if (!isProPlan(billing.planTier)) {
      return NextResponse.json(
        { error: "Upgrade to Pro to use WhatsApp messaging." },
        { status: 403 }
      );
    }

    const payload = payloadSchema.parse(await request.json());
    const result = await sendMessage(payload);
    return NextResponse.json({
      ok: true,
      provider: result.provider,
      status: result.status,
      externalId: result.externalId
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not send message.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
