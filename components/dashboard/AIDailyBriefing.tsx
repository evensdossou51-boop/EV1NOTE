interface AIDailyBriefingProps {
  meetingCount: number;
  nextMeetingLabel: string;
  conflictCount: number;
  pendingTaskCount: number;
  unreadEmailCount: number;
}

export function AIDailyBriefing({
  meetingCount,
  nextMeetingLabel,
  conflictCount,
  pendingTaskCount,
  unreadEmailCount
}: AIDailyBriefingProps) {
  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
      <h3 className="text-lg font-semibold text-slate-900">AI Daily Briefing</h3>
      <p className="text-sm text-slate-500">Here&apos;s what you need to know.</p>
      <ul className="mt-3 space-y-2 text-sm text-slate-700">
        <li>You have {meetingCount} meetings today.</li>
        <li>Your next meeting is {nextMeetingLabel}.</li>
        <li>
          {conflictCount} scheduling conflict detected.
          <button className="ml-2 rounded-lg border border-border px-2 py-1 text-xs">
            View conflict
          </button>
        </li>
        <li>You have {pendingTaskCount} pending tasks.</li>
        <li>You have {unreadEmailCount} unread important emails.</li>
      </ul>
      <button className="mt-4 w-full rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 px-3 py-2 text-sm font-medium text-white">
        Play Briefing
      </button>
    </section>
  );
}
