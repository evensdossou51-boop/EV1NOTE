import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";

const profileSchema = z.object({
  first_name: z.string().trim().min(1).max(80),
  last_name: z.string().trim().min(1).max(80),
  phone_number: z.string().trim().min(5).max(30),
  avatar_data_url: z
    .string()
    .startsWith("data:image/")
    .max(300000)
    .nullable()
    .optional()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request);
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = profileSchema.parse(await request.json());
    const now = new Date().toISOString();

    const { data, error } = await supabase
      .from("user_profiles")
      .upsert(
        {
          user_id: user.id,
          first_name: payload.first_name,
          last_name: payload.last_name,
          phone_number: payload.phone_number,
          avatar_data_url: payload.avatar_data_url ?? null,
          onboarding_completed_at: now,
          updated_at: now
        },
        { onConflict: "user_id" }
      )
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ profile: data });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not save profile.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
