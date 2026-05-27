import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { ensureWorkspaceContext, setActiveWorkspace } from "@/lib/workspace";

const payloadSchema = z.object({
  workspace_id: z.string().uuid()
});

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "workspace_active", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = payloadSchema.parse(await request.json());
    await setActiveWorkspace(supabase, user.id, payload.workspace_id);
    const context = await ensureWorkspaceContext(supabase, user.id);
    return NextResponse.json(context);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not set active workspace.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
