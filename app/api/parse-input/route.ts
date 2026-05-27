import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { parseNaturalInput } from "@/lib/ai-parser";
import { getUserOrError } from "@/lib/auth";

const parsePayloadSchema = z.object({
  text: z.string().min(1),
  language_hint: z.string().trim().min(2).max(16).optional()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "parse_input", maxRequests: 40, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;

  try {
    const payload = parsePayloadSchema.parse(await request.json());
    const text = payload.text.trim();
    if (!text) {
      return NextResponse.json({ error: "Input text is required." }, { status: 400 });
    }

    const parsed = await parseNaturalInput(text, payload.language_hint);
    return NextResponse.json(parsed);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Parsing failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
