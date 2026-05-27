"use client";

import dynamic from "next/dynamic";

const ResetPasswordForm = dynamic(
  () =>
    import("@/app/reset-password/reset-password-form").then(
      (mod) => mod.ResetPasswordForm
    ),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto mt-16 max-w-md rounded-3xl border border-border bg-white p-8 shadow-card">
        <p className="text-sm text-slate-500">Loading password reset...</p>
      </div>
    )
  }
);

export function ResetPasswordFormLoader() {
  return <ResetPasswordForm />;
}

