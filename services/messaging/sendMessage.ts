import { sendReminderMessage, type MessagingProvider } from "@/lib/notifications";

type MessageChannel = "whatsapp";

interface SendMessageInput {
  provider?: MessagingProvider;
  channel: MessageChannel;
  to: string;
  message: string;
  templateName?: string;
  variables?: Record<string, string | number | boolean | null | undefined>;
}

function resolveMessageBody(input: SendMessageInput) {
  if (!input.templateName) return input.message;

  const vars = input.variables ?? {};
  return Object.entries(vars).reduce((acc, [key, value]) => {
    return acc.replace(new RegExp(`{{\\s*${key}\\s*}}`, "g"), String(value ?? ""));
  }, input.message);
}

export async function sendMessage(input: SendMessageInput) {
  const body = resolveMessageBody(input);

  return sendReminderMessage({
    provider: input.provider,
    channel: input.channel,
    to: input.to,
    message: body
  });
}
