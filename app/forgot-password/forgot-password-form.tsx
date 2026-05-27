"use client";

import Link from "next/link";
import { type FormEvent, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getAuthCallbackUrl } from "@/lib/auth-redirect";

export function ForgotPasswordForm({
  initialEmail = "",
  initialMessage = null
}: {
  initialEmail?: string;
  initialMessage?: string | null;
}) {
  const [email, setEmail] = useState(initialEmail);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(initialMessage);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      const value = email.trim();
      if (!value) {
        throw new Error("Enter your email address.");
      }

      const supabase = createClient();
      const redirectTo = getAuthCallbackUrl("/reset-password");

      const { error: resetError } = await supabase.auth.resetPasswordForEmail(value, {
        redirectTo
      });
      if (resetError) {
        throw new Error(resetError.message);
      }

      setMessage(
        "If an account exists for this email, we sent a reset link. Check your inbox and spam folder."
      );
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not send reset email."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto mt-16 max-w-md rounded-3xl border border-border bg-white p-8 shadow-card">
      <div className="mb-4">
        <Link
          href="/login"
          className="inline-flex rounded-full border border-border px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 hover:text-slate-900"
        >
          Back to Sign In
        </Link>
      </div>
      <h1 className="text-2xl font-semibold text-ink">Reset your password</h1>
      <p className="mt-2 text-sm text-slate-500">
        Enter your email and we will send a secure password reset link.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        <label className="block text-sm text-slate-700">
          Email
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="mt-1 w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            required
          />
        </label>

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Sending link..." : "Send reset link"}
        </button>
      </form>

      {error ? (
        <p className="mt-3 rounded-lg bg-red-50 p-2 text-sm text-red-600">{error}</p>
      ) : null}
      {message ? (
        <p className="mt-3 rounded-lg bg-green-50 p-2 text-sm text-green-700">
          {message}
        </p>
      ) : null}
    </div>
  );
}
