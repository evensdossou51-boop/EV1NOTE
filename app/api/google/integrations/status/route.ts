import { NextRequest } from "next/server";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import {
  buildGoogleIntegrationStatuses,
  getGoogleIntegrationStatusByKey,
  type GoogleIntegrationKey
} from "@/lib/google-integrations";
import { apiError, apiSuccess } from "@/lib/api-response";

const VALID_INTEGRATION_KEYS: GoogleIntegrationKey[] = [
  "calendar",
  "tasks",
  "gmail",
  "contacts",
  "docs",
  "sheets",
  "meet"
];

function isValidIntegrationKey(value: string | null): value is GoogleIntegrationKey {
  if (!value) return false;
  return VALID_INTEGRATION_KEYS.includes(value as GoogleIntegrationKey);
}

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_integration_status", maxRequests: 90, windowSeconds: 60 }
  });
  if (auth.response) return auth.response;
  const { supabase, user } = auth;

  try {
    const [connection, sessionResult] = await Promise.all([
      getGoogleConnectionState(supabase, user.id),
      supabase.auth.getSession()
    ]);

    const accessToken =
      sessionResult.data.session?.provider_token ??
      (await getStoredGoogleAccessToken(user.id));
    const tokenAvailable = Boolean(accessToken);
    const key = request.nextUrl.searchParams.get("integration");

    if (isValidIntegrationKey(key)) {
      const status = await getGoogleIntegrationStatusByKey(key, {
        connected: connection.connected,
        tokenAvailable,
        accessToken
      });
      if (!status) {
        return apiError("Integration not found.", { status: 404 });
      }
      return apiSuccess({ integration: status });
    }

    const integrations = await buildGoogleIntegrationStatuses({
      connected: connection.connected,
      tokenAvailable,
      accessToken
    });

    return apiSuccess({
      integrations,
      connectedGoogleAccount: connection.googleAccountEmail
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load integration status.";
    return apiError(message, { status: 500 });
  }
}
