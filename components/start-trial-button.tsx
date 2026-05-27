"use client";

import { useState } from "react";

type PlanTier = "starter" | "pro";

interface StartTrialButtonProps {
  plan?: PlanTier;
  buttonLabel: string;
  variant?: "light" | "primary";
  className?: string;
  errorClassName?: string;
  showPlanPicker?: boolean;
}

export function StartTrialButton({
  plan = "starter",
  buttonLabel,
  variant = "light",
  className = "",
  errorClassName = "text-red-200",
  showPlanPicker = false
}: StartTrialButtonProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [selectedPlan, setSelectedPlan] = useState<PlanTier>(plan);

  const activePlan = selectedPlan ?? plan;

  async function continueToSignup() {
    setLoading(true);
    setError(null);
    const planParam = encodeURIComponent(activePlan);
    window.location.href = `/signup?plan=${planParam}`;
  }

  return (
    <div className="mt-6">
      <button
        onClick={() => {
          if (showPlanPicker) {
            setShowPlanModal(true);
            return;
          }
          setShowGuide(true);
        }}
        disabled={loading}
        className={`inline-flex rounded-xl px-5 py-3 text-sm font-semibold transition disabled:opacity-60 ${
          variant === "primary"
            ? "bg-ink text-white hover:opacity-90"
            : "bg-white text-ink hover:opacity-90"
        } ${className}`}
      >
        {loading ? "Opening..." : buttonLabel}
      </button>
      {error ? <p className={`mt-2 text-xs ${errorClassName}`}>{error}</p> : null}

      {showPlanModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 px-4">
          <div className="w-full max-w-xl rounded-2xl border border-sky-200 bg-white p-5 shadow-2xl">
            <p className="inline-flex rounded-full bg-sky-100 px-2 py-1 text-xs font-medium text-sky-700">
              Choose your plan
            </p>
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              Pick the subscription you want to start.
            </h3>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <button
                onClick={() => setSelectedPlan("starter")}
                className={`rounded-xl border p-3 text-left transition ${
                  selectedPlan === "starter"
                    ? "border-slate-900 bg-slate-50"
                    : "border-border bg-white hover:bg-slate-50"
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">Starter</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">$20/mo</p>
                <p className="mt-1 text-xs text-slate-600">
                  Daily scheduling and core automation.
                </p>
              </button>

              <button
                onClick={() => setSelectedPlan("pro")}
                className={`rounded-xl border p-3 text-left transition ${
                  selectedPlan === "pro"
                    ? "border-slate-900 bg-slate-50"
                    : "border-border bg-white hover:bg-slate-50"
                }`}
              >
                <p className="text-sm font-semibold text-slate-900">Pro</p>
                <p className="mt-1 text-xl font-semibold text-slate-900">$35/mo</p>
                <p className="mt-1 text-xs text-slate-600">
                  Voice + WhatsApp + advanced automation.
                </p>
              </button>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowPlanModal(false)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowPlanModal(false);
                  setShowGuide(true);
                }}
                className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showGuide ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 px-4">
          <div className="w-full max-w-md rounded-2xl border border-sky-200 bg-white p-5 shadow-2xl">
            <p className="inline-flex rounded-full bg-sky-100 px-2 py-1 text-xs font-medium text-sky-700">
              Before you continue
            </p>
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              Quick setup before you start.
            </h3>
            <p className="mt-1 text-xs font-medium uppercase tracking-wide text-slate-500">
              Selected plan: {activePlan === "pro" ? "Pro" : "Starter"}
            </p>
            <p className="mt-2 text-sm text-slate-600">
              You will create your account first, then choose the Google Calendar you
              want to use later inside Settings.
            </p>
            <ul className="mt-3 space-y-1 text-sm text-slate-700">
              <li>1. Create your EasyNote account</li>
              <li>2. Complete secure checkout</li>
              <li>3. Connect the desired Google Calendar in Settings</li>
            </ul>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowGuide(false)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-slate-700"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowGuide(false);
                  void continueToSignup();
                }}
                className="rounded-lg bg-ink px-3 py-2 text-sm font-medium text-white"
              >
                Continue
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
