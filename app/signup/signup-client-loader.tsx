"use client";

import dynamic from "next/dynamic";

const SignupClient = dynamic(
  () => import("@/app/signup/signup-client").then((mod) => mod.SignupClient),
  {
    ssr: false,
    loading: () => (
      <div className="mt-5 rounded-xl border border-border bg-slate-50 p-4 text-sm text-slate-500">
        Loading signup form...
      </div>
    )
  }
);

type PlanTier = "starter" | "pro";

interface SignupClientLoaderProps {
  plan: PlanTier;
  authenticated: boolean;
  initialEmail: string;
  initialFirstName: string;
  initialLastName: string;
  initialPhone: string;
  profileComplete: boolean;
}

export function SignupClientLoader(props: SignupClientLoaderProps) {
  return <SignupClient {...props} />;
}
