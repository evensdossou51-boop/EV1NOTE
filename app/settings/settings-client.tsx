"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BellRing,
  CreditCard,
  Link2,
  LogOut,
  Scale,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isProPlan, type PlanTier } from "@/lib/billing";
import { GOOGLE_ALL_SCOPES_STRING } from "@/lib/google-scopes";
import { getGoogleLinkCallbackUrl } from "@/lib/auth-redirect";
import type {
  LegalDisclaimerAcceptanceRow,
  NotificationSettingsRow,
  ReminderChannel
} from "@/lib/types";
import { clearTutorialState, readTutorialState, writeTutorialState } from "@/lib/tutorial";

type UpgradePreview = {
  amountDueNow: number | null;
  currency: string | null;
  prorationDate: number;
  requiresCheckout: boolean;
  trialing: boolean;
  currentPeriodEnd: string | null;
};

type DowngradeResult = {
  scheduled: boolean;
  effectiveAt?: string;
  message?: string;
};

export function SettingsClient({
  initialSettings,
  legalLogs,
  legalLogsMissingTable,
  planTier,
  billingStatus,
  billingPeriodEnd,
  googleConnected,
  googleAccountEmail,
  showTutorial
}: {
  initialSettings: NotificationSettingsRow;
  legalLogs: LegalDisclaimerAcceptanceRow[];
  legalLogsMissingTable: boolean;
  planTier: PlanTier;
  billingStatus: string | null;
  billingPeriodEnd: string | null;
  googleConnected: boolean;
  googleAccountEmail: string | null;
  showTutorial: boolean;
}) {
  const router = useRouter();
  const initialProEnabled = isProPlan(planTier);
  const [liveProEnabled, setLiveProEnabled] = useState(initialProEnabled);
  const proEnabled = liveProEnabled;
  const initialChannel: ReminderChannel =
    !initialProEnabled && initialSettings.default_channel !== "google"
      ? "google"
      : initialSettings.default_channel;

  const [channel, setChannel] = useState<ReminderChannel>(initialChannel);
  const [whatsappNumber, setWhatsappNumber] = useState(
    initialSettings.whatsapp_number ?? ""
  );
  const [saving, setSaving] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [paymentMethodLoading, setPaymentMethodLoading] = useState(false);
  const [upgradePreviewLoading, setUpgradePreviewLoading] = useState(false);
  const [upgradeEstimateLoading, setUpgradeEstimateLoading] = useState(false);
  const [upgradeProcessing, setUpgradeProcessing] = useState(false);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeAccepted, setUpgradeAccepted] = useState(false);
  const [upgradePreview, setUpgradePreview] = useState<UpgradePreview | null>(null);
  const [downgradeModalOpen, setDowngradeModalOpen] = useState(false);
  const [downgradeAccepted, setDowngradeAccepted] = useState(false);
  const [downgradeProcessing, setDowngradeProcessing] = useState(false);
  const [downgradeResult, setDowngradeResult] = useState<DowngradeResult | null>(null);
  const [connectingGoogle, setConnectingGoogle] = useState(false);
  const [tutorialOpen, setTutorialOpen] = useState(false);
  const [tutorialSaving, setTutorialSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const connectSectionRef = useRef<HTMLElement | null>(null);
  const connectButtonRef = useRef<HTMLButtonElement | null>(null);
  const cardClass =
    "rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_30px_rgba(15,23,42,0.06)] sm:p-6";
  const titleClass = "flex items-center gap-2 text-base font-semibold text-ink";

  async function signOutEverywhere() {
    const supabase = createClient();
    await supabase.auth.signOut({ scope: "global" });
    router.replace("/");
    router.refresh();
  }

  async function saveNotificationSettings() {
    setSaving(true);
    setError(null);
    setMessage(null);

    try {
      if (!proEnabled && channel !== "google") {
        throw new Error(
          "Upgrade to Pro in Billing to use WhatsApp notifications."
        );
      }

      const res = await fetch("/api/settings/notifications", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          default_channel: channel,
          whatsapp_number: whatsappNumber || null
        })
      });

      const payload = await res.json();
      if (!res.ok) {
        throw new Error(payload.error ?? "Could not save settings.");
      }

      setMessage("Notification settings saved.");
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Could not save settings."
      );
    } finally {
      setSaving(false);
    }
  }

  async function openBillingPortal() {
    setBillingLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/portal", { method: "POST" });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not open billing portal.");
      }
      if (!payload.url) {
        throw new Error("Billing URL is missing.");
      }
      window.location.href = payload.url;
    } catch (portalError) {
      setError(
        portalError instanceof Error
          ? portalError.message
          : "Could not open billing portal."
      );
    } finally {
      setBillingLoading(false);
    }
  }

  async function editPaymentMethod() {
    setPaymentMethodLoading(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/payment-method", {
        method: "POST"
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not open payment methods.");
      }
      if (!payload.url) {
        throw new Error("Billing URL is missing.");
      }
      window.location.href = payload.url;
    } catch (portalError) {
      setError(
        portalError instanceof Error
          ? portalError.message
          : "Could not open payment methods."
      );
    } finally {
      setPaymentMethodLoading(false);
    }
  }

  function formatMoney(amountMinor: number | null, currency: string | null) {
    if (amountMinor === null) return "Calculated at checkout";
    const safeCurrency = (currency ?? "usd").toUpperCase();
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: safeCurrency
    }).format(amountMinor / 100);
  }

  async function loadUpgradePreview({
    openModal,
    interactive
  }: {
    openModal: boolean;
    interactive: boolean;
  }) {
    if (interactive) {
      setUpgradePreviewLoading(true);
      setError(null);
      setMessage(null);
    } else {
      setUpgradeEstimateLoading(true);
    }

    try {
      const response = await fetch("/api/billing/upgrade-preview", {
        method: "POST"
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not load upgrade details.");
      }

      if (payload.alreadyPro) {
        setLiveProEnabled(true);
        if (interactive) {
          setMessage("Your account is already on Pro.");
          router.refresh();
        }
        return;
      }

      const preview: UpgradePreview = {
        amountDueNow:
          typeof payload.amountDueNow === "number" ? payload.amountDueNow : null,
        currency: typeof payload.currency === "string" ? payload.currency : null,
        prorationDate:
          typeof payload.prorationDate === "number"
            ? payload.prorationDate
            : Math.floor(Date.now() / 1000),
        requiresCheckout: Boolean(payload.requiresCheckout),
        trialing: Boolean(payload.trialing),
        currentPeriodEnd:
          typeof payload.currentPeriodEnd === "string" ? payload.currentPeriodEnd : null
      };

      setUpgradePreview(preview);

      if (openModal) {
        setUpgradeAccepted(false);
        setUpgradeModalOpen(true);
      }
    } catch (previewError) {
      if (interactive) {
        setError(
          previewError instanceof Error
            ? previewError.message
            : "Could not load upgrade details."
        );
      }
    } finally {
      if (interactive) setUpgradePreviewLoading(false);
      else setUpgradeEstimateLoading(false);
    }
  }

  async function startUpgradeFlow() {
    await loadUpgradePreview({ openModal: true, interactive: true });
  }

  function startDowngradeFlow() {
    setError(null);
    setMessage(null);
    setDowngradeAccepted(false);
    setDowngradeModalOpen(true);
  }

  async function confirmDowngrade() {
    if (!downgradeAccepted || downgradeProcessing) return;
    setDowngradeProcessing(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/downgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acceptDowngradeTerms: true })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not schedule downgrade.");
      }

      const result: DowngradeResult = {
        scheduled: Boolean(payload.scheduled),
        effectiveAt:
          typeof payload.effectiveAt === "string" ? payload.effectiveAt : undefined,
        message: typeof payload.message === "string" ? payload.message : undefined
      };
      setDowngradeResult(result);
      setDowngradeModalOpen(false);
      setMessage(result.message ?? "Downgrade scheduled for next billing period.");
      router.refresh();
    } catch (downgradeError) {
      setError(
        downgradeError instanceof Error
          ? downgradeError.message
          : "Could not schedule downgrade."
      );
    } finally {
      setDowngradeProcessing(false);
    }
  }

  async function confirmUpgrade() {
    if (!upgradeAccepted || upgradeProcessing || !upgradePreview) return;
    setUpgradeProcessing(true);
    setError(null);
    setMessage(null);

    try {
      const response = await fetch("/api/billing/upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          acceptBillingChanges: true,
          prorationDate: upgradePreview.prorationDate
        })
      });
      const payload = await response.json();
      if (!response.ok) {
        throw new Error(payload.error ?? "Could not upgrade subscription.");
      }

      if (typeof payload.url === "string" && payload.url) {
        window.location.href = payload.url;
        return;
      }

      setUpgradeModalOpen(false);
      setMessage(payload.message ?? "Upgraded to Pro successfully.");
      router.refresh();
    } catch (upgradeError) {
      setError(
        upgradeError instanceof Error
          ? upgradeError.message
          : "Could not upgrade subscription."
      );
    } finally {
      setUpgradeProcessing(false);
    }
  }

  async function connectGoogleCalendar() {
    setConnectingGoogle(true);
    setError(null);
    setMessage(null);

    const supabase = createClient();
    const redirectTo = getGoogleLinkCallbackUrl();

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
      setConnectingGoogle(false);
    }
  }

  async function finishTutorial() {
    if (tutorialSaving) return;
    setTutorialSaving(true);
    try {
      await fetch("/api/onboarding/tutorial-complete", { method: "POST" });
      clearTutorialState();
      setTutorialOpen(false);
      router.refresh();
    } finally {
      setTutorialSaving(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function refreshEntitlement() {
      try {
        const response = await fetch("/api/billing/entitlement", { method: "GET" });
        const payload = await response.json();
        if (!response.ok || cancelled) return;
        if (payload.proEnabled) {
          setLiveProEnabled(true);
          router.refresh();
        }
      } catch {
        // Keep current state when entitlement check fails.
      }
    }

    if (!initialProEnabled) {
      void refreshEntitlement();
    }

    return () => {
      cancelled = true;
    };
  }, [initialProEnabled, router]);

  useEffect(() => {
    if (!showTutorial) return;
    const state = readTutorialState();
    if (state?.active && state.phase === "settings") {
      setTutorialOpen(true);
      return;
    }
    if (window.location.search.includes("tutorial=1")) {
      writeTutorialState({ active: true, phase: "settings", step: 0 });
      setTutorialOpen(true);
    }
  }, [showTutorial]);

  useEffect(() => {
    if (proEnabled || upgradePreview || upgradeEstimateLoading) return;
    void loadUpgradePreview({ openModal: false, interactive: false });
  }, [proEnabled, upgradePreview, upgradeEstimateLoading]);

  return (
    <div className="space-y-4 sm:space-y-5">
      {tutorialOpen ? (
        <div className="fixed inset-0 z-40 bg-black/35">
          <div className="absolute inset-0" />
        </div>
      ) : null}

      <section
        ref={connectSectionRef}
        className={`${cardClass} ${
          tutorialOpen ? "relative z-50 border-sky-400 ring-2 ring-sky-300" : ""
        }`}
      >
        <h2 className={titleClass}>
          <Link2 className="h-4 w-4 text-indigo-600" />
          Google Account
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          EasyNote uses your Google login for Calendar, Tasks, Gmail, Contacts,
          Docs, Sheets, and Meet-ready scheduling.
        </p>

        {googleConnected ? (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Connected{googleAccountEmail ? ` as ${googleAccountEmail}` : ""}.
          </p>
        ) : (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
            Not connected yet.
          </p>
        )}

        {!googleConnected ? (
          <button
            ref={connectButtonRef}
            onClick={connectGoogleCalendar}
            disabled={connectingGoogle}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
          >
            {connectingGoogle ? "Redirecting..." : "Refresh Google Login"}
          </button>
        ) : null}

        {tutorialOpen ? (
          <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50 p-3">
            <p className="text-xs font-medium uppercase tracking-wide text-sky-700">
              Guided Tutorial
            </p>
            <p className="mt-1 text-sm text-sky-900">
              EasyNote uses Google login only. If permissions are missing, refresh
              Google login and approve access once.
            </p>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => void finishTutorial()}
                disabled={tutorialSaving}
                className="rounded-lg border border-sky-200 bg-white px-3 py-1.5 text-xs text-sky-700 disabled:opacity-60"
              >
                {tutorialSaving ? "Saving..." : "Skip tutorial"}
              </button>
              <button
                onClick={() => void finishTutorial()}
                disabled={tutorialSaving}
                className="rounded-lg bg-sky-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              >
                {tutorialSaving ? "Saving..." : "Finish tutorial"}
              </button>
            </div>
          </div>
        ) : null}
      </section>

      <section className={cardClass}>
        <h2 className={titleClass}>
          <BellRing className="h-4 w-4 text-indigo-600" />
          Reminder Channel
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Choose how EasyNote should send reminders beyond Google Calendar.
        </p>

        <div className="mt-4 grid grid-cols-2 gap-2">
          {(["google", "whatsapp"] as ReminderChannel[]).map((value) => (
            <button
              key={value}
              onClick={() => {
                if (!proEnabled && value !== "google") {
                  setMessage(null);
                  setError(
                    "Upgrade to Pro in Billing to use WhatsApp notifications."
                  );
                  return;
                }
                setError(null);
                setChannel(value);
              }}
              className={`rounded-xl border px-2 py-2 text-xs capitalize transition sm:px-3 sm:text-sm ${
                channel === value
                  ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                : !proEnabled && value !== "google"
                  ? "border-amber-300 bg-amber-50 text-amber-700"
                  : "border-border bg-white text-slate-700"
              }`}
            >
              {!proEnabled && value !== "google" ? `${value} (Pro)` : value}
            </button>
          ))}
        </div>

        <div className="mt-4 grid gap-3">
          <label className="text-sm text-slate-700">
            WhatsApp Number (E.164)
            <input
              value={whatsappNumber}
              onChange={(e) => setWhatsappNumber(e.target.value)}
              placeholder="+15551234567"
              className="mt-1 w-full rounded-xl border border-border px-3 py-2.5 text-sm outline-none ring-accent focus:ring-2"
            />
          </label>
        </div>

        <button
          onClick={saveNotificationSettings}
          disabled={saving}
          className="mt-5 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
        >
          {saving ? "Saving..." : "Save notification settings"}
        </button>

        {message ? (
          <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            {message}
          </p>
        ) : null}
        {error ? (
          <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        ) : null}
      </section>

      <section className={cardClass}>
        <h2 className={titleClass}>
          <CreditCard className="h-4 w-4 text-indigo-600" />
          Billing
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Current plan:{" "}
          <span className="font-medium text-slate-900">
            {proEnabled ? "Pro" : "Starter"}
          </span>
          {billingStatus ? ` (${billingStatus})` : ""}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          Secure checkout and billing are powered by Stripe.
        </p>
        {billingPeriodEnd ? (
          <p className="mt-1 text-xs text-slate-500">
            Renews on {new Date(billingPeriodEnd).toLocaleDateString("en-US")}.
          </p>
        ) : null}
        {proEnabled && downgradeResult?.scheduled ? (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Downgrade scheduled for{" "}
            {downgradeResult.effectiveAt
              ? new Date(downgradeResult.effectiveAt).toLocaleDateString("en-US")
              : "your next billing date"}
            . You keep Pro access until then, and Starter pricing applies after.
          </p>
        ) : null}
        {!proEnabled ? (
          <p className="mt-2 text-xs text-slate-600">
            {upgradeEstimateLoading
              ? "Calculating Pro upgrade estimate..."
              : `Estimated due now to upgrade: ${formatMoney(
                  upgradePreview?.amountDueNow ?? null,
                  upgradePreview?.currency ?? null
                )}`}
          </p>
        ) : null}
        <div className="mt-5 flex flex-wrap gap-2.5">
          {proEnabled ? (
            <>
              <button
                onClick={startDowngradeFlow}
                className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-sm font-medium text-amber-800"
              >
                Downgrade to Starter
              </button>
              <button
                onClick={openBillingPortal}
                disabled={billingLoading}
                className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {billingLoading ? "Opening..." : "Manage billing"}
              </button>
            </>
          ) : (
            <button
              onClick={startUpgradeFlow}
              disabled={upgradePreviewLoading}
              className="rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
            >
              {upgradePreviewLoading ? "Checking upgrade..." : "Upgrade to Pro"}
            </button>
          )}
          <button
            onClick={editPaymentMethod}
            disabled={paymentMethodLoading}
            className="inline-flex items-center gap-2 rounded-xl border border-border bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            {paymentMethodLoading ? (
              "Opening..."
            ) : (
              <>
                <svg
                  xmlns="http://www.w3.org/2000/svg"
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-4 w-4"
                >
                  <path d="M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2H3V5Zm0 4h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9Zm4 5a1 1 0 1 0 0 2h3a1 1 0 1 0 0-2H7Z" />
                </svg>
                <span>Edit payment method</span>
              </>
            )}
          </button>
        </div>
      </section>

      <section className={cardClass}>
        <h2 className={titleClass}>
          <LogOut className="h-4 w-4 text-indigo-600" />
          Session
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Sign out from this account and revoke active sessions.
        </p>
        <button
          onClick={signOutEverywhere}
          className="mt-4 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-slate-800"
        >
          Sign out everywhere
        </button>
      </section>

      <section className={cardClass}>
        <h2 className={titleClass}>
          <Scale className="h-4 w-4 text-indigo-600" />
          Legal Consent Log
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          We store each accepted billing disclaimer for legal and audit history.
        </p>

        {legalLogsMissingTable ? (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Legal consent log table is not installed yet. Run the latest Supabase SQL
            update to enable disclaimer records.
          </p>
        ) : legalLogs.length === 0 ? (
          <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
            No disclaimer acceptances recorded yet.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {legalLogs.map((log) => (
              <div key={log.id} className="rounded-xl border border-border bg-slate-50 px-3 py-2.5">
                <p className="text-sm font-medium text-slate-900">
                  {log.disclaimer_key === "billing_upgrade"
                    ? "Billing Upgrade Disclaimer"
                    : "Billing Downgrade Disclaimer"}{" "}
                  ({log.disclaimer_version})
                </p>
                <p className="mt-1 text-xs text-slate-700">{log.disclaimer_text}</p>
                <p className="mt-1 text-xs text-slate-500">
                  Accepted on{" "}
                  {new Date(log.accepted_at).toLocaleString("en-US", {
                    dateStyle: "medium",
                    timeStyle: "short"
                  })}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {upgradeModalOpen && upgradePreview ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <p className="inline-flex rounded-full bg-sky-100 px-2 py-1 text-xs font-medium text-sky-700">
              Confirm upgrade
            </p>
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              Switch from Starter to Pro?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {upgradePreview.requiresCheckout
                ? "We will open secure Stripe checkout to complete your Pro subscription."
                : "Your plan changes immediately after payment succeeds."}
            </p>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <p>
                Amount due now:{" "}
                <span className="font-semibold text-slate-900">
                  {formatMoney(upgradePreview.amountDueNow, upgradePreview.currency)}
                </span>
              </p>
              {upgradePreview.trialing ? (
                <p className="mt-1 text-xs text-slate-500">
                  You are on trial. Stripe may charge less (or $0 now) based on trial
                  timing.
                </p>
              ) : null}
              {upgradePreview.currentPeriodEnd ? (
                <p className="mt-1 text-xs text-slate-500">
                  Current billing period ends on{" "}
                  {new Date(upgradePreview.currentPeriodEnd).toLocaleDateString("en-US")}.
                </p>
              ) : null}
            </div>

            <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={upgradeAccepted}
                onChange={(e) => setUpgradeAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                I accept billing changes and authorize EasyNote to process this upgrade.
              </span>
            </label>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setUpgradeModalOpen(false)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmUpgrade}
                disabled={!upgradeAccepted || upgradeProcessing}
                className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white transition hover:bg-slate-800 disabled:opacity-60"
              >
                {upgradeProcessing ? "Processing..." : "Confirm and upgrade"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {downgradeModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 px-4">
          <div className="w-full max-w-md rounded-2xl border border-border bg-white p-5 shadow-2xl">
            <p className="inline-flex rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
              Confirm downgrade
            </p>
            <h3 className="mt-3 text-lg font-semibold text-slate-900">
              Downgrade from Pro to Starter?
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              This change is scheduled for your next billing period. You keep Pro
              access until then.
            </p>
            <div className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
              <p>No immediate downgrade is applied today.</p>
              <p className="mt-1">No immediate proration charge is applied now.</p>
              <p className="mt-1">
                On the next renewal date, billing switches to Starter pricing.
              </p>
            </div>

            <label className="mt-3 flex items-start gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={downgradeAccepted}
                onChange={(e) => setDowngradeAccepted(e.target.checked)}
                className="mt-0.5"
              />
              <span>I understand this downgrade takes effect next billing period.</span>
            </label>

            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setDowngradeModalOpen(false)}
                className="rounded-lg border border-border px-3 py-2 text-sm text-slate-700 transition hover:bg-slate-50"
              >
                Keep Pro
              </button>
              <button
                onClick={confirmDowngrade}
                disabled={!downgradeAccepted || downgradeProcessing}
                className="rounded-lg bg-amber-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-amber-700 disabled:opacity-60"
              >
                {downgradeProcessing ? "Scheduling..." : "Schedule downgrade"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}


