"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { GOOGLE_ALL_SCOPES_STRING } from "@/lib/google-scopes";
import { getGoogleLinkCallbackUrl } from "@/lib/auth-redirect";

type IntegrationKey =
  | "calendar"
  | "tasks"
  | "gmail"
  | "contacts"
  | "docs"
  | "sheets"
  | "meet";

type IntegrationStatus =
  | "connected"
  | "not_connected"
  | "missing_scopes"
  | "reconnect_required"
  | "coming_soon";

type IntegrationPayload = {
  key: IntegrationKey;
  label: string;
  endpoint: string;
  availability: "active" | "coming_soon";
  status: IntegrationStatus;
  requiredScopes: string[];
  missingScopes: string[];
  message: string;
};

export function GoogleIntegrationPanel({
  integration,
  featureSummary
}: {
  integration: IntegrationKey;
  featureSummary: string;
}) {
  const [loading, setLoading] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<IntegrationPayload | null>(null);

  async function reconnectGoogle() {
    setReconnecting(true);
    setError(null);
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
      setReconnecting(false);
    }
  }

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/google/integrations/status?integration=${integration}`,
          { method: "GET", cache: "no-store" }
        );
        const body = (await response.json()) as {
          ok?: boolean;
          error?: string | null;
          data?: { integration?: IntegrationPayload };
        };
        if (!response.ok || !body.ok) {
          throw new Error(body.error ?? "Could not load integration status.");
        }
        if (!cancelled) {
          setPayload(body.data?.integration ?? null);
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Could not load integration status."
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [integration]);

  return (
    <section className="rounded-2xl border border-border bg-white p-4 shadow-card">
      <h3 className="text-base font-semibold text-ink">Integration Readiness</h3>
      <p className="mt-1 text-sm text-slate-600">{featureSummary}</p>

      {loading ? (
        <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          Checking Google integration status...
        </p>
      ) : error ? (
        <p className="mt-3 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>
      ) : payload ? (
        <div className="mt-3 space-y-3">
          {payload.status === "missing_scopes" ||
          payload.status === "reconnect_required" ||
          payload.status === "not_connected" ? (
            <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2">
              <p className="text-xs text-indigo-800">
                Reconnect Google to enable all integrations.
              </p>
              <button
                onClick={() => void reconnectGoogle()}
                disabled={reconnecting}
                className="mt-2 rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-60"
              >
                {reconnecting
                  ? "Redirecting..."
                  : "Reconnect Google to enable all integrations"}
              </button>
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
