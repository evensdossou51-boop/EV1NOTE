import { env } from "@/lib/env";
import type { EasyNoteChatContext } from "@/lib/ai-chat-agent";

interface GeminiGenerateResponse {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
}

function buildSummaryPrompt(message: string, context: EasyNoteChatContext) {
  return [
    "You are the Google Workspace analysis specialist for EasyNote.",
    "Summarize the user's calendar/task context in a concise, executive-assistant style.",
    "Be quick, precise, and straight to the point.",
    "Use 1-3 short sentences maximum.",
    "Give the best next-step recommendation when useful.",
    "Mention only what is present in the provided context. Do not invent events.",
    "If there are no events or tasks, say that clearly.",
    "",
    `User request: ${message}`,
    `Timezone: ${context.timezone ?? "America/New_York"}`,
    `Calendar items: ${JSON.stringify(context.todayEvents ?? [])}`,
    `Tasks: ${JSON.stringify(context.tasks ?? [])}`
  ].join("\n");
}

async function generateWithGeminiModel(model: string, message: string, context: EasyNoteChatContext) {
  const url = new URL(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent`
  );
  url.searchParams.set("key", env.geminiApiKey);

  const response = await fetch(url.toString(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          role: "user",
          parts: [{ text: buildSummaryPrompt(message, context) }]
        }
      ],
      generationConfig: {
        temperature: 0.2,
        maxOutputTokens: 500
      }
    })
  });

  if (!response.ok) {
    throw new Error(await response.text());
  }

  const payload = (await response.json()) as GeminiGenerateResponse;
  return (
    payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text)
      .filter(Boolean)
      .join("")
      .trim() ?? ""
  );
}

export async function summarizeWorkspaceWithGemini(
  message: string,
  context: EasyNoteChatContext
) {
  if (!env.geminiApiKey) return null;

  try {
    const summary = await generateWithGeminiModel(env.geminiModel, message, context);
    if (summary) {
      return { summary, model: env.geminiModel };
    }
  } catch {
    if (env.geminiModel === "gemini-2.5-flash") return null;
  }

  try {
    const summary = await generateWithGeminiModel("gemini-2.5-flash", message, context);
    if (!summary) return null;
    return { summary, model: "gemini-2.5-flash" };
  } catch {
    return null;
  }
}
