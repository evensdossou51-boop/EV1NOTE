import { redirect } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  AtSign,
  CalendarDays,
  Check,
  CheckCircle2,
  FileText,
  LockKeyhole,
  Mic,
  Pencil,
  Sparkles,
  Zap
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { GoogleCalendarIcon, WhatsAppIcon } from "@/components/google-product-icons";

function LogoMark() {
  return (
    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[linear-gradient(135deg,var(--en-accent),var(--en-accent-2))] text-white shadow-[0_14px_30px_rgba(15,23,42,0.18)] sm:h-11 sm:w-11">
      <Pencil className="h-4 w-4 fill-current sm:h-5 sm:w-5" aria-hidden="true" />
    </div>
  );
}

function MiniLogoMark() {
  return (
    <span className="inline-flex h-5 w-5 items-center justify-center rounded-md bg-[linear-gradient(135deg,var(--en-accent),var(--en-accent-2))] text-white">
      <Pencil className="h-3 w-3 fill-current" aria-hidden="true" />
    </span>
  );
}

function TrustItem({
  icon,
  label
}: {
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2 text-xs font-semibold text-slate-900 sm:text-sm lg:text-base">
      {icon}
      <span className="min-w-0 leading-snug">{label}</span>
    </span>
  );
}

function FlowCard({
  title,
  line1,
  line2,
  icon,
  tool,
  tone = "accent"
}: {
  title: string;
  line1: string;
  line2: string;
  icon: React.ReactNode;
  tool: React.ReactNode;
  tone?: "accent" | "green" | "amber";
}) {
  const toneClass =
    tone === "green" ? "text-emerald-700" : tone === "amber" ? "text-amber-600" : "text-[var(--en-accent)]";

  return (
    <article className="flex min-h-[252px] flex-col items-center rounded-2xl border border-slate-200/80 bg-white px-4 py-5 text-center shadow-[0_18px_45px_rgba(15,23,42,0.08)]">
      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-slate-100 text-[var(--en-accent)] shadow-[inset_0_0_22px_rgba(255,255,255,0.78)]">
        {icon}
      </div>
      <h3 className={`text-base font-bold leading-tight ${toneClass}`}>{title}</h3>
      <p className="mt-4 text-sm leading-6 text-slate-900">{line1}</p>
      <p className="text-sm leading-6 text-slate-900">{line2}</p>
      <div className="mt-auto flex items-center justify-center gap-2 pt-5 text-xs font-medium text-slate-600">
        {tool}
      </div>
    </article>
  );
}

export default async function HomePage() {
  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/dashboard");
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-[linear-gradient(180deg,var(--en-bg-top)_0%,var(--en-surface)_58%,var(--en-bg-bottom)_100%)] text-slate-950">
      <section className="mx-auto w-full max-w-[1440px] px-4 pb-6 pt-5 sm:px-8 sm:pb-10 sm:pt-7 lg:px-12">
        <header className="flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5 sm:gap-3" aria-label="EasyNote home">
            <LogoMark />
            <span className="text-2xl font-extrabold tracking-[-0.02em] text-slate-950 sm:text-3xl">EasyNote</span>
          </Link>

          <div className="flex items-center gap-3 sm:gap-5">
            <Link href="/pricing" className="hidden text-base font-semibold text-slate-950 transition hover:text-[var(--en-accent)] sm:inline-flex">
              Pricing
            </Link>
            <Link href="/login" className="text-sm font-semibold text-slate-950 transition hover:text-[var(--en-accent)] sm:text-base">
              Log in
            </Link>
            <Link
              href="/pricing"
              className="hidden rounded-xl bg-[linear-gradient(135deg,var(--en-accent),var(--en-accent-2))] px-6 py-3 text-base font-bold text-white shadow-[0_14px_28px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 hover:shadow-[0_18px_34px_rgba(15,23,42,0.2)] sm:inline-flex"
            >
              Start Free
            </Link>
          </div>
        </header>

        <section id="features" className="grid items-center gap-5 py-7 sm:py-10 lg:grid-cols-[0.92fr_1.08fr] lg:gap-12 lg:py-14">
          <div className="max-w-[610px]">
            <p className="inline-flex items-center gap-2 rounded-full bg-slate-200/60 px-4 py-2.5 text-sm font-semibold text-[var(--en-accent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.86)] sm:px-5 sm:py-3 sm:text-base lg:text-lg">
              <Sparkles className="h-4 w-4 sm:h-5 sm:w-5" />
              AI Assistant for your day
            </p>

            <h1
              className="home-hero-title mt-4 w-full font-extrabold leading-[0.98] tracking-normal text-slate-950 sm:mt-5 lg:mt-7 lg:w-[760px]"
            >
              <span className="block lg:w-[760px] lg:whitespace-nowrap">One sentence.</span>
              <br />
              <span className="bg-[linear-gradient(135deg,var(--en-accent),#64748b)] bg-clip-text text-transparent">
                Everything
              </span>
              <br />
              organized.
            </h1>

            <p className="home-hero-copy mt-4 max-w-[340px] text-slate-600 sm:mt-5 sm:max-w-[560px] lg:mt-7">
              EasyNote turns your message into notes, events, tasks, and reminders - automatically synced to Google
              Calendar, Tasks, and WhatsApp.
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-4 sm:mt-6 sm:gap-5 lg:mt-9">
              <Link
                href="/pricing"
                className="inline-flex h-12 min-w-40 items-center justify-center gap-4 rounded-xl bg-[linear-gradient(135deg,var(--en-accent),var(--en-accent-2))] px-5 text-sm font-bold text-white shadow-[0_16px_32px_rgba(15,23,42,0.18)] transition hover:-translate-y-0.5 sm:h-[52px] sm:min-w-44 sm:gap-5 sm:px-6 sm:text-base lg:h-14 lg:min-w-52 lg:gap-6 lg:px-7 lg:text-lg"
              >
                Start Free
                <ArrowRight className="h-5 w-5 sm:h-6 sm:w-6" />
              </Link>
            </div>

            <div className="mt-5 grid max-w-full grid-cols-2 items-center gap-x-4 gap-y-2.5 sm:mt-6 sm:flex sm:flex-wrap sm:gap-x-7 sm:gap-y-3 lg:mt-9 lg:gap-x-9 lg:gap-y-4">
              <TrustItem icon={<Zap className="h-4 w-4 fill-current text-[var(--en-accent)] sm:h-5 sm:w-5" />} label="AI Powered" />
              <TrustItem icon={<LockKeyhole className="h-4 w-4 text-emerald-600 sm:h-5 sm:w-5" />} label="Secure & Private" />
              <span className="col-span-2 sm:col-span-1">
                <TrustItem
                  icon={<CheckCircle2 className="h-4 w-4 text-amber-500 sm:h-5 sm:w-5" />}
                  label="Payments handled by Stripe"
                />
              </span>
            </div>
          </div>

          <div className="relative mx-auto hidden w-full max-w-[760px] pt-4 lg:block lg:pt-0">
            <article className="relative z-20 mx-auto max-w-[455px] rounded-3xl border border-slate-200/80 bg-white p-8 shadow-[0_26px_60px_rgba(15,23,42,0.12)] lg:mr-[116px]">
              <div className="flex items-start gap-5">
                <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full bg-[linear-gradient(135deg,var(--en-accent),var(--en-accent-2))] text-white shadow-[0_16px_34px_rgba(15,23,42,0.18)]">
                  <Sparkles className="h-9 w-9" />
                </div>
                <div>
                  <p className="text-base font-semibold text-slate-950">You said:</p>
                  <p className="mt-4 text-base leading-8 text-slate-950">
                    "Meeting with David tomorrow at 3PM. Remind me on WhatsApp and create follow-up tasks."
                  </p>
                </div>
              </div>
            </article>

            <div className="relative z-10 hidden h-[92px] lg:block" aria-hidden="true">
              <div className="absolute left-1/2 top-0 h-11 w-px bg-slate-300" />
              <div className="absolute left-[12%] right-[8%] top-11 h-px bg-slate-300" />
              <div className="absolute left-[12%] top-11 h-9 w-px bg-slate-300" />
              <div className="absolute left-[37%] top-11 h-9 w-px bg-slate-300" />
              <div className="absolute left-[62%] top-11 h-9 w-px bg-slate-300" />
              <div className="absolute left-[87%] top-11 h-9 w-px border-l border-dashed border-slate-300" />
            </div>

            <div className="relative z-20 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <FlowCard
                title="Event created"
                line1="Meeting with David"
                line2="Tomorrow, 3:00 PM"
                icon={<CalendarDays className="h-8 w-8" />}
                tool={
                  <>
                    <GoogleCalendarIcon className="h-5 w-5" />
                    <span>Google Calendar</span>
                  </>
                }
              />
              <FlowCard
                title="Tasks added"
                line1="Prepare meeting agenda"
                line2="Send follow-up email"
                tone="green"
                icon={<Check className="h-9 w-9 text-emerald-600" />}
                tool={
                  <>
                    <CheckCircle2 className="h-5 w-5 text-[var(--en-accent)]" />
                    <span>Google Tasks</span>
                  </>
                }
              />
              <FlowCard
                title="Reminder sent"
                line1="You'll be reminded"
                line2="on WhatsApp"
                tone="green"
                icon={<WhatsAppIcon className="h-9 w-9" />}
                tool={
                  <>
                    <WhatsAppIcon className="h-5 w-5" />
                    <span>WhatsApp</span>
                  </>
                }
              />
              <FlowCard
                title="Notes saved"
                line1="Meeting with David"
                line2="notes saved"
                tone="amber"
                icon={<FileText className="h-8 w-8 text-amber-500" />}
                tool={
                  <>
                    <MiniLogoMark />
                    <span>EasyNote</span>
                  </>
                }
              />
            </div>

            <p className="mt-7 text-center text-2xl font-medium italic text-[var(--en-accent)]">
              All done. Automatically.
            </p>
            <div className="mx-auto mt-1 h-6 w-64 rounded-[50%] border-t-4 border-slate-300" aria-hidden="true" />
          </div>
        </section>
      </section>

      <section
        id="integrations"
        className="shrink-0 border-t border-slate-200/80 bg-white/72 px-4 py-3 backdrop-blur sm:px-8 sm:py-4 lg:px-12"
      >
        <div className="mx-auto w-full max-w-[980px]">
          <p className="mx-auto max-w-[280px] text-center text-sm font-bold leading-snug text-slate-950 sm:max-w-none sm:text-base">Works seamlessly with the tools you already use</p>
          <div className="mx-auto mt-3 grid max-w-[330px] grid-cols-2 items-center justify-center gap-x-4 gap-y-2.5 text-xs font-medium text-slate-900 sm:mt-4 sm:flex sm:max-w-none sm:flex-wrap sm:gap-x-9 sm:gap-y-3 sm:text-sm">
            <span className="inline-flex min-w-0 items-center gap-2 sm:gap-3">
              <GoogleCalendarIcon className="h-5 w-5 sm:h-6 sm:w-6" />
              <span className="min-w-0">Google Calendar</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-2 sm:gap-3">
              <CheckCircle2 className="h-5 w-5 text-[var(--en-accent)] sm:h-6 sm:w-6" />
              <span className="min-w-0">Google Tasks</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-2 sm:gap-3">
              <WhatsAppIcon className="h-5 w-5 sm:h-6 sm:w-6" />
              <span className="min-w-0">WhatsApp</span>
            </span>
            <span className="inline-flex min-w-0 items-center gap-2 sm:gap-3">
              <Mic className="h-5 w-5 text-[var(--en-accent)] sm:h-6 sm:w-6" />
              <span className="min-w-0">Voice Input</span>
            </span>
            <span className="col-span-2 inline-flex min-w-0 items-center justify-center gap-2 sm:col-span-1 sm:gap-3">
              <AtSign className="h-5 w-5 text-[var(--en-accent)] sm:h-6 sm:w-6" />
              <span className="min-w-0">@ Mentions</span>
            </span>
          </div>
        </div>
      </section>
    </main>
  );
}
