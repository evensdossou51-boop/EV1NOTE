import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getUserOrError } from "@/lib/auth";

const paramsSchema = z.object({
  id: z.string().uuid()
});

const updateContactSchema = z.object({
  display_name: z.string().trim().min(1).max(120).optional(),
  whatsapp_number: z.string().trim().min(6).max(32).nullable().optional(),
  aliases: z.array(z.string().trim().min(1).max(60)).max(12).optional().nullable()
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "contacts_patch", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const rawParams = await context.params;
    const { id } = paramsSchema.parse(rawParams);
    const payload = updateContactSchema.parse(await request.json());

    const updatePayload: Record<string, unknown> = {};
    if (typeof payload.display_name === "string") {
      updatePayload.display_name = payload.display_name.trim();
    }
    if (payload.whatsapp_number !== undefined) {
      updatePayload.whatsapp_number = payload.whatsapp_number?.trim() || null;
    }
    if (payload.aliases !== undefined) {
      const aliases =
        payload.aliases?.map((alias) => alias.trim()).filter(Boolean) ?? [];
      updatePayload.aliases = aliases.length > 0 ? aliases : null;
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: "No updates provided." }, { status: 400 });
    }
    updatePayload.updated_at = new Date().toISOString();

    const { data, error } = await supabase
      .from("user_contacts")
      .update(updatePayload)
      .eq("id", id)
      .eq("user_id", user.id)
      .select(
        "id,user_id,workspace_id,display_name,whatsapp_number,aliases,created_at,updated_at"
      )
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ contact: data });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update contact.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "contacts_delete", maxRequests: 30, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const rawParams = await context.params;
    const { id } = paramsSchema.parse(rawParams);

    const { error } = await supabase
      .from("user_contacts")
      .delete()
      .eq("id", id)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete contact.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
