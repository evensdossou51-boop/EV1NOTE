"use client";

import { useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { GOOGLE_ALL_SCOPES_STRING } from "@/lib/google-scopes";
import { getAuthCallbackUrl } from "@/lib/auth-redirect";

type PlanTier = "starter" | "pro";

interface SignupClientProps {
  plan: PlanTier;
  authenticated: boolean;
  initialEmail: string;
  initialFirstName: string;
  initialLastName: string;
  initialPhone: string;
  profileComplete: boolean;
}

function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export function SignupClient({
  plan,
  authenticated,
  initialEmail,
  initialFirstName,
  initialLastName,
  initialPhone,
  profileComplete
}: SignupClientProps) {
  const [fullName, setFullName] = useState(
    [initialFirstName, initialLastName].filter(Boolean).join(" ")
  );
  const [phone, setPhone] = useState(initialPhone);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const fullNameInputRef = useRef<HTMLInputElement | null>(null);
  const phoneInputRef = useRef<HTMLInputElement | null>(null);

  async function startCheckout(selectedPlan: PlanTier) {
    const response = await fetch("/api/billing/stripe-checkout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan: selectedPlan })
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error ?? "Could not start checkout.");
    }
    if (!payload.url) {
      throw new Error("Checkout URL is missing from response.");
    }
    window.location.href = payload.url;
  }

  async function saveProfile() {
    const currentFullName = (fullNameInputRef.current?.value ?? fullName).trim();
    const currentPhone = (phoneInputRef.current?.value ?? phone).trim();
    setFullName(currentFullName);
    setPhone(currentPhone);

    const parsed = splitFullName(currentFullName);
    if (!parsed.firstName || !parsed.lastName) {
      throw new Error("Please enter your full name (first and last).");
    }
    if (!currentPhone || currentPhone.replace(/\D/g, "").length < 7) {
      throw new Error("Please enter a valid phone number.");
    }

    const response = await fetch("/api/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        first_name: parsed.firstName,
        last_name: parsed.lastName,
        phone_number: currentPhone,
        avatar_data_url: null
      })
    });

    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload.error ?? "Could not save profile.");
    }
  }

  async function handleGoogleSignup() {
    setLoading(true);
    setError(null);
    setMessage(null);

    const supabase = createClient();
    const redirectTo = getAuthCallbackUrl(`/signup?plan=${plan}`);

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

  async function handleContinueAuthenticated() {
    setLoading(true);
    setError(null);
    setMessage(null);

    try {
      if (!profileComplete) {
        await saveProfile();
      }
      await startCheckout(plan);
    } catch (continueError) {
      setError(
        continueError instanceof Error
          ? continueError.message
          : "Could not continue to checkout."
      );
      setLoading(false);
    }
  }

  return (
    <div className="mt-4 space-y-3 sm:mt-5 sm:space-y-4">
      {!authenticated ? (
        <>
          <button
            onClick={handleGoogleSignup}
            disabled={loading}
            className="w-full max-w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-60 sm:py-3"
          >
            {loading ? "Connecting..." : "Continue with Google"}
          </button>
          <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-800 sm:text-sm">
            Google is the only login method. During signup, approve EasyNote access
            for Calendar, Tasks, Gmail, Contacts, Docs, Sheets, and Meet.
          </p>
        </>
      ) : (
        <div className="space-y-2.5 sm:space-y-3">
          <p className="rounded-xl bg-green-50 px-3 py-2 text-xs text-green-700">
            Signed in with Google as {initialEmail}. Complete details and continue to checkout.
          </p>

          <label className="block text-xs text-slate-700 sm:text-sm">
            Full name
            <input
              ref={fullNameInputRef}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="First and last name"
              className="mt-1 w-full max-w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <label className="block text-xs text-slate-700 sm:text-sm">
            Phone number
            <input
              ref={phoneInputRef}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+15551234567"
              className="mt-1 w-full max-w-full rounded-xl border border-border px-3 py-2 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>

          <button
            type="button"
            onClick={handleContinueAuthenticated}
            disabled={loading}
            className="w-full max-w-full rounded-xl bg-ink px-4 py-2.5 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-60 sm:py-3"
          >
            {loading ? "Continuing..." : "Continue to checkout"}
          </button>
        </div>
      )}

      {message ? (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{message}</p>
      ) : null}
      {error ? (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
      ) : null}
    </div>
  );
}
