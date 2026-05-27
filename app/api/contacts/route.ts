import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";
import { ensureWorkspaceContext } from "@/lib/workspace";

const createContactSchema = z.object({
  display_name: z.string().trim().min(1).max(120),
  whatsapp_number: z.string().trim().min(6).max(32).nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(60)).max(12).optional()
});

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "contacts_get", maxRequests: 120, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;
  const workspaceContext = await ensureWorkspaceContext(supabase, user.id);

  const { data, error } = await supabase
    .from("user_contacts")
    .select(
      "id,user_id,workspace_id,display_name,whatsapp_number,aliases,created_at,updated_at"
    )
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .order("display_name", { ascending: true });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }

  return NextResponse.json({ contacts: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "contacts_post", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;
  const workspaceContext = await ensureWorkspaceContext(supabase, user.id);

  try {
    const payload = createContactSchema.parse(await request.json());
    const aliases =
      payload.aliases?.map((alias) => alias.trim()).filter(Boolean) ?? [];

    const { data, error } = await supabase
      .from("user_contacts")
      .insert({
        user_id: user.id,
        workspace_id: workspaceContext.activeWorkspaceId,
        display_name: payload.display_name.trim(),
        whatsapp_number: payload.whatsapp_number?.trim() || null,
        aliases: aliases.length > 0 ? aliases : null
      })
      .select(
        "id,user_id,workspace_id,display_name,whatsapp_number,aliases,created_at,updated_at"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ contact: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not create contact.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
