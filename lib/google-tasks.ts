export interface GoogleTaskListOption {
  id: string;
  title: string;
}

export interface GoogleTaskItem {
  id: string;
  title: string;
  notes?: string | null;
  due?: string | null;
  status?: "needsAction" | "completed" | string;
  completed?: string | null;
  updated?: string | null;
  selfLink?: string | null;
  taskListId: string;
  taskListTitle: string;
}

interface CreateTaskPayload {
  taskListId: string;
  title: string;
  notes?: string;
  dueAt?: string | null;
}

interface UpdateTaskPayload {
  taskListId: string;
  taskId: string;
  title?: string;
  notes?: string | null;
  dueAt?: string | null;
  status?: "needsAction" | "completed";
}

export async function listGoogleTaskLists(accessToken: string) {
  const response = await fetch("https://tasks.googleapis.com/tasks/v1/users/@me/lists", {
    headers: {
      Authorization: `Bearer ${accessToken}`
    }
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Tasks list failed: ${errorBody}`);
  }

  const data = (await response.json()) as {
    items?: Array<{ id: string; title: string }>;
  };

  const lists: GoogleTaskListOption[] = (data.items ?? []).map((item) => ({
    id: item.id,
    title: item.title
  }));

  return lists;
}

export async function createGoogleTask(accessToken: string, payload: CreateTaskPayload) {
  const response = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      payload.taskListId
    )}/tasks`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        title: payload.title,
        notes: payload.notes,
        due: payload.dueAt ?? undefined
      })
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Tasks insert failed: ${errorBody}`);
  }

  const data = await response.json();
  return data as {
    id: string;
    title?: string;
    due?: string;
    status?: string;
    selfLink?: string;
  };
}

export async function updateGoogleTask(accessToken: string, payload: UpdateTaskPayload) {
  const response = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      payload.taskListId
    )}/tasks/${encodeURIComponent(payload.taskId)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        title: payload.title,
        notes: payload.notes,
        due: payload.dueAt,
        status: payload.status,
        completed: payload.status === "completed" ? new Date().toISOString() : undefined
      })
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Tasks update failed: ${errorBody}`);
  }

  return (await response.json()) as GoogleTaskItem;
}

export async function deleteGoogleTask(
  accessToken: string,
  taskListId: string,
  taskId: string
) {
  const response = await fetch(
    `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(
      taskListId
    )}/tasks/${encodeURIComponent(taskId)}`,
    {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    }
  );

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Google Tasks delete failed: ${errorBody}`);
  }
}

async function listGoogleTasksByList(
  accessToken: string,
  taskListId: string,
  taskListTitle: string
) {
  let pageToken: string | undefined;
  const all: GoogleTaskItem[] = [];

  do {
    const url = new URL(
      `https://tasks.googleapis.com/tasks/v1/lists/${encodeURIComponent(taskListId)}/tasks`
    );
    url.searchParams.set("showCompleted", "true");
    url.searchParams.set("showHidden", "true");
    url.searchParams.set("maxResults", "100");
    if (pageToken) {
      url.searchParams.set("pageToken", pageToken);
    }

    const response = await fetch(url.toString(), {
      headers: {
        Authorization: `Bearer ${accessToken}`
      }
    });

    if (!response.ok) {
      const errorBody = await response.text();
      throw new Error(`Google Tasks list items failed: ${errorBody}`);
    }

    const data = (await response.json()) as {
      items?: Array<{
        id: string;
        title?: string;
        notes?: string;
        due?: string;
        status?: string;
        completed?: string;
        updated?: string;
        selfLink?: string;
      }>;
      nextPageToken?: string;
    };

    const mapped = (data.items ?? []).map<GoogleTaskItem>((task) => ({
      id: task.id,
      title: task.title?.trim() || "Untitled task",
      notes: task.notes ?? null,
      due: task.due ?? null,
      status: task.status ?? "needsAction",
      completed: task.completed ?? null,
      updated: task.updated ?? null,
      selfLink: task.selfLink ?? null,
      taskListId,
      taskListTitle
    }));
    all.push(...mapped);
    pageToken = data.nextPageToken;
  } while (pageToken);

  return all;
}

export async function listGoogleTasks(accessToken: string) {
  const lists = await listGoogleTaskLists(accessToken);
  const results = await Promise.all(
    lists.map((list) => listGoogleTasksByList(accessToken, list.id, list.title))
  );

  return results
    .flat()
    .sort((a, b) => {
      const aTime = a.due ? +new Date(a.due) : 0;
      const bTime = b.due ? +new Date(b.due) : 0;
      return aTime - bTime;
    });
}
