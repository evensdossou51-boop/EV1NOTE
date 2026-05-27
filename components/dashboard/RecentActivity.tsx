interface ActivityItem {
  id: string;
  label: string;
  timestamp: string;
}

interface RecentActivityProps {
  items: ActivityItem[];
}

export function RecentActivity({ items }: RecentActivityProps) {
  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Recent Activity</h3>
      </div>
      <div className="mt-3 space-y-2">
        {items.length === 0 ? (
          <p className="rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-500">
            No activity yet.
          </p>
        ) : (
          items.slice(0, 8).map((item) => (
            <article key={item.id} className="rounded-xl border border-indigo-100 px-3 py-2">
              <p className="text-sm text-slate-800">{item.label}</p>
              <p className="mt-1 text-xs text-slate-500">{item.timestamp}</p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
