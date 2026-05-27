import { NextRequest, NextResponse } from "next/server";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { listGoogleTaskLists } from "@/lib/google-tasks";

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_tasklists", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const connection = await getGoogleConnectionState(supabase, user.id);
    if (!connection.connected) {
      return NextResponse.json(
        {
          error:
            "Google Tasks access is missing. Sign in with Google again and approve EasyNote permissions."
        },
        { status: 400 }
      );
    }

    const {
      data: { session }
    } = await supabase.auth.getSession();
    const token = session?.provider_token ?? (await getStoredGoogleAccessToken(user.id));

    if (!token) {
      return NextResponse.json(
        {
          error:
            "Google Tasks access is missing. Open Settings and reconnect Google once."
        },
        { status: 400 }
      );
    }

    const taskLists = await listGoogleTaskLists(token);
    return NextResponse.json({ taskLists });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load task lists.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
