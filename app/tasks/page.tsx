import { AppShell } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { GoogleIntegrationPanel } from "@/components/integrations/google-integration-panel";
import { requireUser } from "@/lib/data";
import { isMissingColumnError } from "@/lib/supabase-errors";
import type { TaskItemRow } from "@/lib/types";
import { TasksWeeklyClient } from "@/app/tasks/tasks-weekly-client";

export default async function TasksPage() {
  const { user, supabase, profile, workspaceContext } = await requireUser();
  const displayName =
    `${profile?.first_name ?? ""} ${profile?.last_name ?? ""}`.trim() || null;

  let taskQuery = await supabase
    .from("task_items")
    .select("*")
    .eq("user_id", user.id)
    .eq("workspace_id", workspaceContext.activeWorkspaceId)
    .order("created_at", { ascending: false })
    .limit(100);

  if (isMissingColumnError(taskQuery.error, "task_items", "workspace_id")) {
    taskQuery = await supabase
      .from("task_items")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(100);
  }

  const { data, error } = taskQuery;

  const missingTable = error?.code === "42P01";
  const tasks = (data ?? []) as TaskItemRow[];

  return (
    <AppShell
      email={user.email ?? null}
      displayName={displayName}
      avatarDataUrl={profile?.avatar_data_url ?? null}
      title="Tasks"
      subtitle="All task captures from EasyNote and Google Tasks."
    >
      <div className="space-y-3">
        <GoogleIntegrationPanel
          integration="tasks"
          featureSummary="Create and sync tasks with Google Tasks and EasyNote."
        />
        {missingTable ? (
          <EmptyState
            title="Task table not found yet"
            description="Run the task_items migration to enable task history on this page."
          />
        ) : (
          <TasksWeeklyClient initialLocalTasks={tasks} />
        )}
      </div>
    </AppShell>
  );
}
