"use client";

import Link from "next/link";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

function validatePassword(password: string) {
  return {
    min: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password),
    symbol: /[^A-Za-z0-9]/.test(password)
  };
}

function allPasswordRulesPass(password: string) {
  const checks = validatePassword(password);
  return checks.min && checks.upper && checks.lower && checks.number && checks.symbol;
}

export function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [hasSession, setHasSession] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const checks = useMemo(() => validatePassword(password), [password]);

  useEffect(() => {
    let active = true;
    const supabase = createClient();
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setHasSession(Boolean(data.session));
      setCheckingSession(false);
    });
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (!hasSession) {
        throw new Error("Reset session is missing. Request a new reset link.");
      }
      if (!allPasswordRulesPass(password)) {
        throw new Error("Password does not meet all security requirements.");
      }
      if (password !== confirmPassword) {
        throw new Error("Passwords do not match.");
      }

      const supabase = createClient();
      const { error: updateError } = await supabase.auth.updateUser({ password });
      if (updateError) {
        throw new Error(updateError.message);
      }

      await supabase.auth.signOut();
      setMessage("Password updated successfully. Redirecting to sign in...");
      setTimeout(() => {
        window.location.href = "/login?message=Password%20updated.%20Sign%20in%20with%20your%20new%20password.";
      }, 1200);
    } catch (submitError) {
      setError(
        submitError instanceof Error
          ? submitError.message
          : "Could not update password."
      );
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
      <h1 className="text-2xl font-semibold text-ink">Set a new password</h1>
      <p className="mt-2 text-sm text-slate-500">
        Choose a strong new password for your EasyNote account.
      </p>

      {!checkingSession && !hasSession ? (
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          This reset link is missing or expired. Request a new reset email.
        </p>
      ) : null}

      <form onSubmit={handleSubmit} className="mt-6 space-y-3">
        <label className="block text-sm text-slate-700">
          New password
          <div className="mt-1 flex overflow-hidden rounded-xl border border-border">
            <input
              type={showPassword ? "text" : "password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm outline-none"
              required
              disabled={!hasSession || checkingSession}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="border-l border-border px-3 text-xs text-slate-600"
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        <label className="block text-sm text-slate-700">
          Confirm new password
          <div className="mt-1 flex overflow-hidden rounded-xl border border-border">
            <input
              type={showConfirmPassword ? "text" : "password"}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3 py-2 text-sm outline-none"
              required
              disabled={!hasSession || checkingSession}
            />
            <button
              type="button"
              onClick={() => setShowConfirmPassword((v) => !v)}
              className="border-l border-border px-3 text-xs text-slate-600"
            >
              {showConfirmPassword ? "Hide" : "Show"}
            </button>
          </div>
        </label>

        <div className="rounded-xl bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <p>Password requirements:</p>
          <ul className="mt-1 space-y-0.5">
            <li>{checks.min ? "[ok]" : "[ ]"} At least 8 characters</li>
            <li>{checks.upper ? "[ok]" : "[ ]"} One uppercase letter</li>
            <li>{checks.lower ? "[ok]" : "[ ]"} One lowercase letter</li>
            <li>{checks.number ? "[ok]" : "[ ]"} One number</li>
            <li>{checks.symbol ? "[ok]" : "[ ]"} One special character</li>
          </ul>
        </div>

        <button
          type="submit"
          disabled={loading || checkingSession || !hasSession}
          className="w-full rounded-xl bg-ink px-4 py-3 text-sm font-medium text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? "Updating password..." : "Update password"}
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
