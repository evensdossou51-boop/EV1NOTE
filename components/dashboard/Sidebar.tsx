"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { APP_NAME } from "@/lib/constants";
import {
  Bell,
  CheckSquare2,
  Home,
  History,
  NotebookPen,
  Search,
  Settings
} from "lucide-react";
import {
  GmailIcon,
  GoogleCalendarIcon,
  GoogleContactsIcon,
  GoogleDocsIcon,
  GoogleMeetIcon,
  GoogleSheetsIcon,
  WhatsAppIcon
} from "@/components/google-product-icons";

const navItems = [
  { href: "/dashboard", label: "Home", icon: <Home className="h-4 w-4" /> },
  { href: "/calendar", label: "Calendar", icon: <GoogleCalendarIcon className="h-4 w-4" /> },
  { href: "/tasks", label: "Tasks", icon: <CheckSquare2 className="h-4 w-4" /> },
  { href: "/notes", label: "Notes", icon: <NotebookPen className="h-4 w-4" /> },
  { href: "/search", label: "Search", icon: <Search className="h-4 w-4" /> },
  { href: "/activity", label: "Activity", icon: <History className="h-4 w-4" /> },
  { href: "/reminders", label: "Reminders", icon: <Bell className="h-4 w-4" /> },
  { href: "/whatsapp", label: "WhatsApp", icon: <WhatsAppIcon className="h-4 w-4" /> },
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

export function Sidebar() {
  const pathname = usePathname();

  return (
    <div className="h-full">
      <div className="flex h-full w-[236px] flex-col rounded-l-2xl border border-r-0 border-indigo-100 bg-white px-3 py-4 shadow-card">
        <div className="mb-3 flex items-center gap-2 px-1">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-sm font-semibold text-white">
            E
          </div>
          <span className="text-lg font-semibold text-slate-900">{APP_NAME}</span>
        </div>
        <nav className="space-y-1 overflow-hidden">
          {navItems.map((item) => {
            return (
              <Link
                key={`${item.href}-${item.label}`}
                href={item.href}
                className={`flex items-center gap-2.5 rounded-xl px-3 py-1.5 transition ${
                  isActivePath(pathname, item.href)
                    ? "bg-indigo-50 font-medium text-indigo-700"
                    : "text-slate-700 hover:bg-indigo-50 hover:text-indigo-700"
                }`}
                aria-label={item.label}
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
            className="flex items-center gap-2.5 rounded-xl border border-indigo-100 bg-indigo-50 px-3 py-2 text-indigo-700 transition hover:bg-indigo-100"
            aria-label="Settings"
          >
            <Settings className="h-[18px] w-[18px] shrink-0" />
            <span className="text-[15px] font-medium">Settings</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
