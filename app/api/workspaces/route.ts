import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { ensureWorkspaceContext } from "@/lib/workspace";

const createWorkspaceSchema = z.object({
  workspace_name: z.string().trim().min(1).max(80),
  boss_name: z.string().trim().max(120).nullable().optional(),
  boss_email: z.string().trim().email().nullable().optional()
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "workspaces_get", maxRequests: 120, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  const context = await ensureWorkspaceContext(supabase, user.id);
  return NextResponse.json(context);
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "workspaces_post", maxRequests: 20, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const payload = createWorkspaceSchema.parse(await request.json());
    const { data, error } = await supabase
      .from("assistant_workspaces")
      .insert({
        user_id: user.id,
        workspace_name: payload.workspace_name,
        boss_name: payload.boss_name ?? null,
        boss_email: payload.boss_email ?? null,
        is_default: false
      })
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    return NextResponse.json({ workspace: data });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Could not create workspace.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
