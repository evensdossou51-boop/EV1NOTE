import type { SupabaseClient } from "@supabase/supabase-js";
import type { AssistantWorkspaceRow } from "@/lib/types";

export interface ActiveWorkspaceContext {
  activeWorkspaceId: string | null;
  workspaces: AssistantWorkspaceRow[];
}

function sortWorkspaces(rows: AssistantWorkspaceRow[]) {
  return rows.slice().sort((a, b) => {
    if (a.is_default) return -1;
    if (b.is_default) return 1;
    return a.workspace_name.localeCompare(b.workspace_name);
  });
}

export async function ensureWorkspaceContext(
  supabase: SupabaseClient,
  userId: string,
  knownActiveWorkspaceId?: string | null
): Promise<ActiveWorkspaceContext> {
  const { data: existing } = await supabase
    .from("assistant_workspaces")
    .select("*")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  let rows = (existing ?? []) as AssistantWorkspaceRow[];
  if (rows.length === 0) {
    const { data: created } = await supabase
      .from("assistant_workspaces")
      .insert({
        user_id: userId,
        workspace_name: "Personal Workspace",
        boss_name: null,
        boss_email: null,
        is_default: true
      })
      .select("*")
      .single();
    rows = created ? [created as AssistantWorkspaceRow] : [];
  }

  rows = sortWorkspaces(rows);
  const defaultWorkspaceId = rows[0]?.id ?? null;

  let activeWorkspaceId = knownActiveWorkspaceId ?? null;

  if (!activeWorkspaceId) {
    const { data: profile } = await supabase
      .from("user_profiles")
      .select("active_workspace_id")
      .eq("user_id", userId)
      .maybeSingle();
    activeWorkspaceId = (profile?.active_workspace_id as string | null) ?? null;
  }

  if (!activeWorkspaceId || !rows.some((row) => row.id === activeWorkspaceId)) {
    activeWorkspaceId = defaultWorkspaceId;
  }

  return {
    activeWorkspaceId,
    workspaces: rows
  };
}

export async function setActiveWorkspace(
  supabase: SupabaseClient,
  userId: string,
  workspaceId: string
) {
  const { data: exists } = await supabase
    .from("assistant_workspaces")
    .select("id")
    .eq("user_id", userId)
    .eq("id", workspaceId)
    .maybeSingle();
  if (!exists) {
    throw new Error("Workspace not found.");
  }

  const { error } = await supabase
    .from("user_profiles")
    .upsert(
      {
        user_id: userId,
        active_workspace_id: workspaceId
      },
      { onConflict: "user_id" }
    );
  if (error) {
    throw new Error(error.message);
  }
}
