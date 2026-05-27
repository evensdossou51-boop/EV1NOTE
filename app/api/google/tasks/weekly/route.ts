import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { listGoogleTasks } from "@/lib/google-tasks";

const querySchema = z.object({
  weekStart: z.string().datetime().optional(),
  weekEnd: z.string().datetime().optional()
});

function withinRange(iso: string | null | undefined, start: Date, end: Date) {
  if (!iso) return false;
  const value = new Date(iso);
  if (Number.isNaN(value.getTime())) return false;
  return value >= start && value <= end;
}

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_tasks_weekly", maxRequests: 60, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const params = querySchema.parse(
      Object.fromEntries(request.nextUrl.searchParams.entries())
    );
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
          error: "Google Tasks access is missing. Open Settings and reconnect Google once."
        },
        { status: 400 }
      );
    }

    const now = new Date();
    const start = params.weekStart ? new Date(params.weekStart) : now;
    const end = params.weekEnd
      ? new Date(params.weekEnd)
      : new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      return NextResponse.json({ error: "Invalid week range." }, { status: 400 });
    }

    const tasks = await listGoogleTasks(token);

    const ranged = tasks.filter((task) => {
      if (withinRange(task.due, start, end)) return true;
      if (!task.due && task.status !== "completed") return true;
      return false;
    });

    return NextResponse.json({ tasks: ranged });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not load Google tasks.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
