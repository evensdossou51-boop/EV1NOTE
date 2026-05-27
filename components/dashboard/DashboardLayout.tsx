"use client";

import { useState } from "react";
import type { ReactNode } from "react";
import { Menu, X } from "lucide-react";

interface DashboardLayoutProps {
  sidebar: ReactNode;
  topBar: ReactNode;
  main: ReactNode;
  right: ReactNode;
}

export function DashboardLayout({ sidebar, topBar, main, right }: DashboardLayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="h-screen overflow-hidden bg-[radial-gradient(circle_at_top,#eef0ff_0%,#f7f8fc_35%,#f4f5fb_100%)] text-slate-900">
      <div className="mx-auto h-full max-w-[1700px] py-3 pl-0 pr-3 sm:pr-4">
        <div className="mb-2 flex items-center justify-between lg:hidden">
          <button
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="inline-flex items-center justify-center rounded-xl border border-indigo-100 bg-white p-2 text-indigo-700"
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen ? (
          <button
            className="fixed inset-0 z-30 bg-slate-900/25 lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu overlay"
          />
        ) : null}

        <div className="grid h-[calc(100vh-24px)] gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <section className="grid min-h-0 gap-3 overflow-hidden xl:grid-cols-[320px_minmax(0,1fr)]">
            <div className="order-2 min-h-0 overflow-hidden pr-1 xl:order-1">{right}</div>
            <div className="order-1 flex min-h-0 flex-col gap-3 overflow-hidden pr-1 xl:order-2">
              {topBar}
              <div className="min-h-0 overflow-y-auto">{main}</div>
            </div>
          </section>
          <aside
            className={`fixed inset-y-0 right-0 z-40 transform transition-transform duration-200 lg:sticky lg:top-3 lg:h-[calc(100vh-24px)] lg:self-start lg:translate-x-0 ${
              mobileMenuOpen ? "translate-x-0" : "translate-x-full"
            }`}
          >
            <div className="h-full pt-3 lg:pt-0" onClick={() => setMobileMenuOpen(false)}>
              {sidebar}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
