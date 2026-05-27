"use client";

import Link from "next/link";
import { ReactNode, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Bell,
  CheckSquare2,
  Home,
  History,
  LogOut,
  Menu,
  NotebookPen,
  Search,
  Settings,
  X
} from "lucide-react";
import { APP_NAME } from "@/lib/constants";
import { createClient } from "@/lib/supabase/client";
import {
  GmailIcon,
  GoogleCalendarIcon,
  GoogleContactsIcon,
  GoogleDocsIcon,
  GoogleMeetIcon,
  GoogleSheetsIcon,
  WhatsAppIcon
} from "@/components/google-product-icons";

interface AppShellClientProps {
  email: string | null;
  displayName: string | null;
  avatarDataUrl: string | null;
  title: string;
  subtitle?: string;
  children: ReactNode;
}

const navItems = [
  { href: "/dashboard", label: "Home", icon: <Home className="h-4 w-4" /> },
  { href: "/calendar", label: "Calendar", icon: <GoogleCalendarIcon className="h-4 w-4" /> },
  { href: "/tasks", label: "Tasks", icon: <CheckSquare2 className="h-4 w-4" /> },
  { href: "/notes", label: "Notes", icon: <NotebookPen className="h-4 w-4" /> },
  { href: "/search", label: "Search", icon: <Search className="h-4 w-4" /> },
  { href: "/activity", label: "Activity", icon: <History className="h-4 w-4" /> },
  { href: "/reminders", label: "Reminders", icon: <Bell className="h-4 w-4" /> },
  {
    href: "/whatsapp",
    label: "WhatsApp",
    icon: <WhatsAppIcon className="h-4 w-4" />
  },
  { href: "/gmail", label: "Gmail", icon: <GmailIcon className="h-4 w-4" /> },
  { href: "/contacts", label: "Contacts", icon: <GoogleContactsIcon className="h-4 w-4" /> },
  { href: "/docs", label: "Docs", icon: <GoogleDocsIcon className="h-4 w-4" /> },
  { href: "/sheets", label: "Sheets", icon: <GoogleSheetsIcon className="h-4 w-4" /> },
  { href: "/meet", label: "Meet", icon: <GoogleMeetIcon className="h-4 w-4" /> }
];

function isActivePath(pathname: string, href: string) {
  if (href === "/dashboard") return pathname === "/dashboard";
  return pathname.startsWith(href);
}

export function AppShellClient({
  title,
  subtitle,
  children
}: AppShellClientProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,#eef0ff_0%,#f7f8fc_35%,#f4f5fb_100%)]">
      <div className="mx-auto max-w-[1700px] py-3 pl-0 pr-3 sm:pr-4">
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-xl border border-indigo-100 bg-white p-2 text-indigo-700"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileOpen ? (
          <button
            className="fixed inset-0 z-30 bg-slate-900/25 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Close menu overlay"
          />
        ) : null}

        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <main className="min-w-0 rounded-2xl border border-border bg-white p-4 shadow-card sm:p-5">
            <section className="mb-4">
              <h1 className="text-xl font-semibold tracking-tight text-ink sm:text-2xl">{title}</h1>
              {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
            </section>
            {children}
          </main>

          <aside
            className={`fixed inset-y-0 right-0 z-40 transform transition-transform duration-200 lg:sticky lg:top-3 lg:h-[calc(100vh-24px)] lg:self-start lg:translate-x-0 ${
              mobileOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <div className="h-full pt-3 lg:pt-0" onClick={() => setMobileOpen(false)}>
              <div className="flex h-full w-[236px] flex-col rounded-l-2xl border border-r-0 border-indigo-100 bg-white px-3 py-4 shadow-card">
              <div className="mb-3 flex items-center gap-2 px-1">
                <Link href="/dashboard" className="flex items-center gap-2" title={APP_NAME} aria-label={APP_NAME}>
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
                    E
                  </div>
                  <span className="text-lg font-semibold text-slate-900">{APP_NAME}</span>
                </Link>
              </div>

              <nav className="space-y-1 overflow-hidden">
                {navItems.map((item) => {
                  const active = isActivePath(pathname, item.href);
                  return (
                    <Link
                      key={`${item.href}-${item.label}`}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      aria-label={item.label}
                      className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 transition ${
                        active
                          ? "bg-indigo-50 font-medium text-indigo-700"
                          : "text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{item.icon}</span>
                      <span className="text-[15px]">{item.label}</span>
                    </Link>
                  );
                })}
              </nav>

              <div className="mt-auto border-t border-border pt-2.5">
                <Link
                  href="/settings"
                  onClick={() => setMobileOpen(false)}
                  className="mb-2 flex items-center gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-700 transition hover:bg-indigo-100"
                  aria-label="Settings"
                >
                  <Settings className="h-[18px] w-[18px] shrink-0" />
                  <span className="text-[15px] font-medium">Settings</span>
                </Link>
                <button
                  onClick={handleSignOut}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-border px-3 py-2 text-slate-700 transition hover:bg-slate-50"
                  aria-label="Sign out"
                >
                  <LogOut className="h-[18px] w-[18px] shrink-0" />
                  <span className="text-[15px]">Sign out</span>
                </button>
              </div>
            </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
