import { assertRequiredEnv, env } from "@/lib/env";
import type { ReminderChannel } from "@/lib/types";

export type MessagingProvider = "twilio" | "dialog360";

export interface SendReminderMessageParams {
  provider?: MessagingProvider;
  channel: Exclude<ReminderChannel, "google">;
  to: string;
  message: string;
  statusCallbackUrl?: string | null;
}

export interface SendReminderMessageResult {
  provider: MessagingProvider;
  externalId: string | null;
  status: string | null;
  sid?: string | null;
}

export function normalizePhone(input: string | null | undefined): string | null {
  if (!input) return null;
  const compact = input.replace(/\s+/g, "").trim();
  if (!compact) return null;
  return compact.startsWith("+") ? compact : `+${compact}`;
}

export function resolveReminderTarget(
  channel: ReminderChannel,
  whatsappNumber: string | null
): string | null {
  if (channel === "whatsapp") return normalizePhone(whatsappNumber);
  return null;
}

export function getDefaultMessagingProvider(): MessagingProvider {
  if (env.reminderProvider === "dialog360") return "dialog360";
  return "twilio";
}

async function sendWithTwilio(
  params: SendReminderMessageParams
): Promise<SendReminderMessageResult> {
  assertRequiredEnv(["twilioAccountSid", "twilioAuthToken"]);

  const to = `whatsapp:${params.to}`;
  const from = env.twilioWhatsappFrom;

  if (!from) {
    throw new Error("Missing TWILIO_WHATSAPP_FROM");
  }

  const fromValue = !from.startsWith("whatsapp:") ? `whatsapp:${from}` : from;

  const body = new URLSearchParams({
    To: to,
    From: fromValue,
    Body: params.message
  });
  if (params.statusCallbackUrl) {
    body.set("StatusCallback", params.statusCallbackUrl);
  }

  const auth = Buffer.from(
    `${env.twilioAccountSid}:${env.twilioAuthToken}`
  ).toString("base64");

  const response = await fetch(
    `https://api.twilio.com/2010-04-01/Accounts/${env.twilioAccountSid}/Messages.json`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${auth}`,
        "Content-Type": "application/x-www-form-urlencoded"
      },
      body: body.toString()
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Twilio send failed: ${errorBody}`);
  }

  const json = await response.json();
  return {
    provider: "twilio",
    externalId: (json as { sid?: string }).sid ?? null,
    status: (json as { status?: string }).status ?? null,
    sid: (json as { sid?: string }).sid ?? null
  };
}

async function sendWith360Dialog(
  params: SendReminderMessageParams
): Promise<SendReminderMessageResult> {
  if (params.channel !== "whatsapp") {
    throw new Error("360dialog currently supports WhatsApp only.");
  }

  assertRequiredEnv(["dialog360ApiKey"]);
  const baseUrl = env.dialog360BaseUrl || "https://waba-v2.360dialog.io";

  const response = await fetch(`${baseUrl.replace(/\/$/, "")}/messages`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "D360-API-KEY": env.dialog360ApiKey
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      recipient_type: "individual",
      to: params.to.replace(/^\+/, ""),
      type: "text",
      text: {
        body: params.message
      }
    })
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`360dialog send failed: ${errorBody}`);
  }

  const json = (await response.json()) as {
    messages?: Array<{ id?: string }>;
  };
  const id = json.messages?.[0]?.id ?? null;

  return {
    provider: "dialog360",
    externalId: id,
    status: "queued"
  };
}

export async function sendReminderMessage(
  params: SendReminderMessageParams
): Promise<SendReminderMessageResult> {
  const provider = params.provider ?? getDefaultMessagingProvider();

  if (provider === "dialog360") {
    return sendWith360Dialog(params);
  }

  return sendWithTwilio(params);
}
