import { NextRequest } from "next/server";
import { z } from "zod";
import { apiError, apiSuccess } from "@/lib/api-response";
import { resolveGoogleApiContext } from "@/lib/google-api-context";
import { deleteGoogleTask, updateGoogleTask } from "@/lib/google-tasks";

const updateSchema = z.object({
  taskListId: z.string().min(1).default("@default"),
  title: z.string().trim().min(1).max(240).optional(),
  notes: z.string().max(2000).nullable().optional(),
  dueAt: z.string().datetime().nullable().optional(),
  status: z.enum(["needsAction", "completed"]).optional()
});

const deleteSchema = z.object({
  taskListId: z.string().min(1).default("@default")
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_task_update",
      productName: "Tasks"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { taskId } = await context.params;
    const payload = updateSchema.parse(await request.json());
    const task = await updateGoogleTask(google.accessToken, {
      taskId,
      taskListId: payload.taskListId,
      title: payload.title,
      notes: payload.notes,
      dueAt: payload.dueAt,
      status: payload.status
    });

    return apiSuccess({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not update Google Task.";
    return apiError(message, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ taskId: string }> }
) {
  try {
    const google = await resolveGoogleApiContext(request, {
      rateLimitKey: "google_task_delete",
      productName: "Tasks"
    });
    if ("errorResponse" in google) return google.errorResponse;

    const { taskId } = await context.params;
    const payload = deleteSchema.parse(await request.json().catch(() => ({})));
    await deleteGoogleTask(google.accessToken, payload.taskListId, taskId);
    return apiSuccess({ deleted: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not delete Google Task.";
    return apiError(message, { status: 500 });
  }
}
