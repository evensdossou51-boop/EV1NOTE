import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";

const payloadSchema = z.object({
  id: z.string().uuid()
});

export async function PATCH(request: NextRequest) {
  const auth = await getUserOrError(request);
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());
    const { error } = await supabase
      .from("calendar_items")
      .update({
        status: "completed",
        completed_at: new Date().toISOString()
      })
      .eq("id", payload.id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not complete item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

