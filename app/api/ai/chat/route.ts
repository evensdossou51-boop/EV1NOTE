import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { runEasyNoteChat } from "@/lib/ai-chat-agent";
import { summarizeWorkspaceWithGemini } from "@/lib/gemini-workspace-specialist";

const messageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().min(1).max(4000)
});

const payloadSchema = z.object({
  message: z.string().trim().min(1).max(4000),
  conversationId: z.string().uuid().nullable().optional(),
  recentMessages: z.array(messageSchema).max(12).optional(),
  context: z
    .object({
      timezone: z.string().optional(),
      todayEvents: z
        .array(
          z.object({
            title: z.string(),
            start: z.string().nullable(),
            end: z.string().nullable().optional()
          })
        )
        .max(20)
        .optional(),
      tasks: z
        .array(
          z.object({
            title: z.string(),
            dueLabel: z.string().nullable().optional()
          })
        )
        .max(20)
        .optional()
    })
    .optional()
});

async function safeInsertMessage(
  supabase: any,
  params: {
    conversationId: string;
    userId: string;
    role: "user" | "assistant";
    content: string;
    model?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  await supabase.from("assistant_messages").insert({
    conversation_id: params.conversationId,
    user_id: params.userId,
    role: params.role,
    content: params.content,
    model: params.model ?? null,
    metadata: params.metadata ?? {}
  });
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "ai_chat", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());
    const conversationId = payload.conversationId ?? crypto.randomUUID();

    try {
      await supabase.from("assistant_conversations").upsert(
        {
          id: conversationId,
          user_id: user.id,
          title: payload.message.slice(0, 80),
          updated_at: new Date().toISOString()
        },
        { onConflict: "id" }
      );
      await safeInsertMessage(supabase, {
        conversationId,
        userId: user.id,
        role: "user",
        content: payload.message
      });
    } catch {
      // Conversation persistence is optional until the SQL migration is installed.
    }

    const context = payload.context ?? {};
    const result = await runEasyNoteChat({
      message: payload.message,
      recentMessages: payload.recentMessages ?? [],
      context
    });
    let reply = result.reply;
    const model = result.model;
    let specialistModel: string | null = null;

    if (result.action === "summarize_day") {
      const specialist = await summarizeWorkspaceWithGemini(payload.message, context);
      if (specialist) {
        reply = specialist.summary;
        specialistModel = specialist.model;
      }
    }

    try {
      await safeInsertMessage(supabase, {
        conversationId,
        userId: user.id,
        role: "assistant",
        content: reply,
        model,
        metadata: {
          action: result.action,
          confidence: result.confidence,
          specialistModel
        }
      });
    } catch {
      // Keep the chat usable if persistence has not been migrated yet.
    }

    return NextResponse.json({
      conversationId,
      reply,
      action: result.action,
      parsed: result.parsed,
      needsConfirmation: result.needsConfirmation,
      confidence: result.confidence,
      model,
      specialistModel
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "EasyNote could not think through that request.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
