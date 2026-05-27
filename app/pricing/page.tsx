import Link from "next/link";
import { redirect } from "next/navigation";
import { StartTrialButton } from "@/components/start-trial-button";
import { createClient } from "@/lib/supabase/server";

export default async function PricingPage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen bg-gradient-to-b from-white to-slate-100">
      <section className="mx-auto max-w-5xl px-3 pb-10 pt-7 sm:px-4 sm:pt-10">
        <header className="mb-6 flex items-center justify-between">
          <Link href="/" className="text-xl font-semibold text-ink">
            EasyNote
          </Link>
          <Link
            href="/login"
            className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-white"
          >
            Sign in
          </Link>
        </header>

        <section className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
          <p className="text-sm font-medium text-sky-700">Pricing</p>
          <h1 className="mt-2 text-3xl font-semibold text-ink sm:text-4xl">
            Pick the plan that fits your workflow.
          </h1>
          <p className="mt-3 text-sm text-slate-600 sm:text-base">
            EasyNote is built for event management, note-taking, reminders, and daily
            execution in one assistant.
          </p>
        </section>

        <section className="mt-5 grid gap-4 md:grid-cols-2">
          <article className="rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
            <p className="text-sm font-semibold uppercase tracking-wide text-slate-700">
              Starter Plan
            </p>
            <p className="mt-1 text-3xl font-semibold text-ink">$20/mo</p>
            <p className="mt-1 text-sm text-slate-600">
              Handle your daily scheduling automatically.
            </p>

            <ul className="mt-4 list-inside list-disc space-y-1.5 text-sm text-slate-700">
              <li>AI sentence parsing into notes, events, and tasks</li>
              <li>Google Calendar sync for event creation and updates</li>
              <li>Offline capture with automatic sync when online</li>
              <li>Smart conflict checks before scheduling new events</li>
              <li>Basic reminders and limited automation flows</li>
              <li>Text-based commands from one capture box</li>
            </ul>

            <div className="mt-5">
              <StartTrialButton
                plan="starter"
                buttonLabel="Choose Starter"
                variant="primary"
                className="w-full justify-center"
              />
            </div>
          </article>

          <article className="relative rounded-2xl border border-sky-300 bg-sky-50 p-5 shadow-card ring-1 ring-sky-200 sm:p-6">
            <span className="absolute right-4 top-4 rounded-full bg-sky-600 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white">
              Most Popular
            </span>
            <p className="text-sm font-semibold uppercase tracking-wide text-sky-800">
              Pro Plan
            </p>
            <p className="mt-1 text-3xl font-semibold text-slate-900">$35/mo</p>
            <p className="mt-1 text-sm text-slate-700">
              Run your day hands-free with voice and WhatsApp.
            </p>

            <ul className="mt-4 list-inside list-disc space-y-1.5 text-sm text-slate-800">
              <li>Everything in Starter</li>
              <li>Send notes directly to your phone via WhatsApp</li>
              <li>Voice commands for faster daily capture</li>
              <li>Advanced AI responses with stronger context handling</li>
              <li>Priority speed and multi-step automations</li>
              <li>Higher automation ceiling for heavy daily workflows</li>
            </ul>

            <div className="mt-5">
              <StartTrialButton
                plan="pro"
                buttonLabel="Choose Pro"
                variant="primary"
                className="w-full justify-center"
              />
            </div>
          </article>
        </section>

        <section className="mt-5 rounded-2xl border border-border bg-white p-5 shadow-card sm:p-6">
          <h2 className="text-lg font-semibold text-ink">Feature breakdown</h2>
          <div className="mt-3 overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-slate-500">
                <tr>
                  <th className="px-2 py-2 font-medium">Feature</th>
                  <th className="px-2 py-2 font-medium">Starter</th>
                  <th className="px-2 py-2 font-medium">Pro</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                <tr className="border-t border-border">
                  <td className="px-2 py-2">AI sentence parsing</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Notes + event management</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Google Calendar sync</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Task creation / Google Tasks sync</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Offline capture + later sync</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Smart reminders</td>
                  <td className="px-2 py-2">Basic</td>
                  <td className="px-2 py-2">Advanced</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Conflict checks before scheduling</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Search across notes, tasks, and events</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Daily AI briefing</td>
                  <td className="px-2 py-2">Basic</td>
                  <td className="px-2 py-2">Advanced</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Send notes to phone (WhatsApp)</td>
                  <td className="px-2 py-2">Upgrade to Pro</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Voice commands</td>
                  <td className="px-2 py-2">Upgrade to Pro</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Contact / recipient mentions</td>
                  <td className="px-2 py-2">Limited</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Gmail / Docs / Sheets access</td>
                  <td className="px-2 py-2">Upgrade to Pro</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Google Meet support</td>
                  <td className="px-2 py-2">Upgrade to Pro</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Advanced automation depth</td>
                  <td className="px-2 py-2">Limited</td>
                  <td className="px-2 py-2">Expanded</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Priority automation speed</td>
                  <td className="px-2 py-2">Standard</td>
                  <td className="px-2 py-2">Priority</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Workspace / productivity tools</td>
                  <td className="px-2 py-2">Basic</td>
                  <td className="px-2 py-2">Expanded</td>
                </tr>
                <tr className="border-t border-border">
                  <td className="px-2 py-2">Billing support / account settings</td>
                  <td className="px-2 py-2">Included</td>
                  <td className="px-2 py-2">Included</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-slate-500">
            7-day free trial. Secure checkout. Cancel anytime. No hidden fees.
          </p>
        </section>
      </section>
    </main>
  );
}
