"use client";

import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { GOOGLE_ALL_SCOPES_STRING } from "@/lib/google-scopes";
import { getAuthCallbackUrl } from "@/lib/auth-redirect";

export function LoginForm({
  nextPath = "/welcome",
  initialError = null,
  initialMessage = null
}: {
  nextPath?: string;
  initialEmail?: string;
  initialError?: string | null;
  initialMessage?: string | null;
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(initialError);
  const [message] = useState<string | null>(initialMessage);

  async function handleGoogleLogin() {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const redirectTo = getAuthCallbackUrl(nextPath);

    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
        scopes: GOOGLE_ALL_SCOPES_STRING,
        queryParams: {
          access_type: "offline",
          prompt: "consent select_account"
        }
      }
    });

    if (oauthError) {
      setError(oauthError.message);
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-md rounded-3xl border border-border bg-white p-8 shadow-card">
      <div className="mb-4">
        <Link
          href="/"
          className="inline-flex rounded-full border border-border px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          Back to Home
        </Link>
      </div>
      <h1 className="text-2xl font-semibold text-ink">Welcome to EasyNote</h1>
      <p className="mt-2 text-sm text-slate-500">
        Continue with Google to give EasyNote access to Calendar, Tasks, Gmail,
        Contacts, Docs, Sheets, and Meet.
      </p>

      <button
        onClick={handleGoogleLogin}
        disabled={loading}
        className="mt-6 w-full rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading ? "Connecting..." : "Continue with Google"}
      </button>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        EasyNote uses Google as the only login method so your workspace tools are
        available immediately after account setup.
      </p>

      {error ? (
        <div className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">
          {error}
        </div>
      ) : null}
      {message ? (
        <p className="mt-3 rounded-lg bg-green-50 p-2 text-sm text-green-700">{message}</p>
      ) : null}
    </div>
  );
}
