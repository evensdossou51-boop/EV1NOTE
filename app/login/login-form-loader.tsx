"use client";

import dynamic from "next/dynamic";

const LoginForm = dynamic(
  () => import("@/app/login/login-form").then((mod) => mod.LoginForm),
  {
    ssr: false,
    loading: () => (
      <div className="mx-auto mt-16 max-w-md rounded-3xl border border-border bg-white p-8 shadow-card">
        <p className="text-sm text-slate-500">Loading sign in...</p>
      </div>
    )
  }
);

interface LoginFormLoaderProps {
  nextPath?: string;
  initialEmail?: string;
  initialError?: string | null;
  initialMessage?: string | null;
}

export function LoginFormLoader(props: LoginFormLoaderProps) {
  return <LoginForm {...props} />;
}
