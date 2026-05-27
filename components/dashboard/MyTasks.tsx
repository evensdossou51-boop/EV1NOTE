interface TaskPreview {
  id: string;
  title: string;
  dueLabel: string;
}

interface MyTasksProps {
  tasks: TaskPreview[];
  onAddTask: () => void;
  className?: string;
}

export function MyTasks({ tasks, onAddTask, className }: MyTasksProps) {
  return (
    <section
      className={`flex h-full min-h-0 flex-col rounded-2xl border border-indigo-100 bg-white p-4 shadow-card ${className ?? ""}`}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">My Tasks</h3>
        <a href="/calendar" className="text-sm font-medium text-indigo-700">
          View all
        </a>
      </div>
      <div className="mt-3 flex-1 space-y-3 overflow-y-auto pr-1">
        {tasks.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
            No tasks yet.
          </p>
        ) : (
          tasks.slice(0, 8).map((task) => (
            <article key={task.id} className="rounded-xl border border-indigo-100 p-3">
              <div className="flex items-start gap-2">
                <span className="mt-0.5 inline-flex h-4 w-4 rounded border border-indigo-300" />
                <div>
                  <p className="text-sm font-medium text-slate-900">{task.title}</p>
                  <p className="mt-1 text-xs font-medium text-rose-600">{task.dueLabel}</p>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
      <button
        onClick={onAddTask}
        className="mt-3 w-full rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm font-medium text-indigo-700"
      >
        + Add new task
      </button>
    </section>
  );
}
