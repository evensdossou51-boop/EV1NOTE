"use client";

import dynamic from "next/dynamic";

const ForgotPasswordForm = dynamic(
  () =>
    import("@/app/forgot-password/forgot-password-form").then(
      (mod) => mod.ForgotPasswordForm
    ),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto mt-16 max-w-md rounded-3xl border border-border bg-white p-8 shadow-card">
        <p className="text-sm text-slate-500">Loading reset form...</p>
      </div>
    )
  }
);

interface ForgotPasswordFormLoaderProps {
  initialEmail?: string;
  initialMessage?: string | null;
}

export function ForgotPasswordFormLoader(props: ForgotPasswordFormLoaderProps) {
  return <ForgotPasswordForm {...props} />;
}

