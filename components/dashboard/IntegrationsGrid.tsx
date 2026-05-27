interface IntegrationCard {
  name: string;
  description: string;
  status: "Connected" | "Coming Soon";
  tone: string;
}

interface IntegrationsGridProps {
  gmailConnected: boolean;
  calendarConnected: boolean;
  whatsappConnected: boolean;
  meetConnected: boolean;
}

export function IntegrationsGrid({
  gmailConnected,
  calendarConnected,
  whatsappConnected,
  meetConnected
}: IntegrationsGridProps) {
  const items: IntegrationCard[] = [
    {
      name: "Google Calendar",
      description: "Create events, check availability, and manage your schedule.",
      status: calendarConnected ? "Connected" : "Coming Soon",
      tone: "bg-blue-100 text-blue-700"
    },
    {
      name: "Gmail",
      description: "Turn emails into tasks, set reminders, and get AI summaries.",
      status: gmailConnected ? "Connected" : "Coming Soon",
      tone: "bg-rose-100 text-rose-700"
    },
    {
      name: "Docs",
      description: "Create documents, meeting notes, and AI-generated reports.",
      status: "Coming Soon",
      tone: "bg-indigo-100 text-indigo-700"
    },
    {
      name: "Sheets",
      description: "Track tasks, budgets, and data with smart automations.",
      status: "Coming Soon",
      tone: "bg-emerald-100 text-emerald-700"
    },
    {
      name: "Google Meet",
      description: "Add Meet links, join meetings, and get reminders.",
      status: meetConnected ? "Connected" : "Coming Soon",
      tone: "bg-amber-100 text-amber-700"
    },
    {
      name: "Contacts",
      description: "Find people, add attendees, and manage your contacts easily.",
      status: "Coming Soon",
      tone: "bg-cyan-100 text-cyan-700"
    },
    {
      name: "WhatsApp",
      description: "Get reminders, updates, and notifications on WhatsApp.",
      status: whatsappConnected ? "Connected" : "Coming Soon",
      tone: "bg-green-100 text-green-700"
    }
  ];

  return (
    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-card">
      <div className="flex items-center justify-between">
        <h3 className="text-lg font-semibold text-slate-900">Integrations</h3>
        <button className="rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-1.5 text-sm text-indigo-700">
          Manage
        </button>
      </div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {items.map((item) => (
          <article key={item.name} className="rounded-xl border border-indigo-100 p-3">
            <div className="flex items-center gap-2">
              <span className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${item.tone}`}>
                {item.name.charAt(0)}
              </span>
              <p className="font-medium text-slate-900">{item.name}</p>
            </div>
            <p className="mt-1 text-sm text-slate-600">{item.description}</p>
            <span
              className={`mt-3 inline-flex rounded-full px-2 py-1 text-xs font-medium ${
                item.status === "Connected"
                  ? "bg-green-100 text-green-700"
                  : "bg-slate-100 text-slate-500"
              }`}
            >
              {item.status}
            </span>
          </article>
        ))}
      </div>
    </section>
  );
}
