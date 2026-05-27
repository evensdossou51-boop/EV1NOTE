import { NextRequest, NextResponse } from "next/server";
import { getUserOrError } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "tutorial_complete", maxRequests: 20, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  const now = new Date().toISOString();
  const { error } = await supabase.from("user_profiles").upsert(
    {
      user_id: user.id,
      dashboard_tutorial_completed_at: now,
      updated_at: now
    },
    { onConflict: "user_id" }
  );

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ ok: true });
}
