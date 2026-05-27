import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { deleteGoogleCalendarEvent } from "@/lib/google-calendar";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { isMissingColumnError } from "@/lib/supabase-errors";

const payloadSchema = z.object({
  id: z.string().uuid(),
  deleteFromGoogle: z.boolean().optional().default(false),
  googleAccessToken: z.string().nullable().optional()
});

export async function DELETE(request: NextRequest) {
  const auth = await getUserOrError(request);
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());

    let existingRes = await supabase
      .from("calendar_items")
      .select("id,google_calendar_event_id,google_calendar_id")
      .eq("id", payload.id)
      .eq("user_id", user.id)
      .single();

    if (isMissingColumnError(existingRes.error, "calendar_items", "google_calendar_id")) {
      existingRes = await supabase
        .from("calendar_items")
        .select("id,google_calendar_event_id")
        .eq("id", payload.id)
        .eq("user_id", user.id)
        .single();
    }

    const { data: existingRaw, error: existingError } = existingRes;
    const existing = existingRaw
      ? ({
          id: (existingRaw as { id: string }).id,
          google_calendar_event_id: (existingRaw as { google_calendar_event_id?: string | null })
            .google_calendar_event_id ?? null,
          google_calendar_id: (existingRaw as { google_calendar_id?: string | null })
            .google_calendar_id ?? null
        } as {
          id: string;
          google_calendar_event_id: string | null;
          google_calendar_id: string | null;
        })
      : null;

    if (existingError || !existing) {
      return NextResponse.json({ error: "Calendar item not found." }, { status: 404 });
    }

    const {
      data: { session }
    } = await supabase.auth.getSession();
    const googleAccessToken =
      payload.googleAccessToken ??
      session?.provider_token ??
      (await getStoredGoogleAccessToken(user.id));

    if (payload.deleteFromGoogle && googleAccessToken && existing.google_calendar_event_id) {
      await deleteGoogleCalendarEvent(
        googleAccessToken,
        existing.google_calendar_event_id,
        existing.google_calendar_id
      );
    }

    const { error } = await supabase
      .from("calendar_items")
      .delete()
      .eq("id", payload.id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not delete calendar item.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
