import { NextRequest } from "next/server";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";
import { getGoogleIntegrationStatusByKey } from "@/lib/google-integrations";
import { apiError, apiSuccess } from "@/lib/api-response";

export async function GET(request: NextRequest) {
  const auth = await getUserOrError(request, {
    rateLimit: { key: "google_meet", maxRequests: 60, windowSeconds: 60 }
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
    const integration = await getGoogleIntegrationStatusByKey("meet", {
      connected: connection.connected,
      tokenAvailable: Boolean(accessToken),
      accessToken
    });

    if (!integration) {
      return apiError("Integration not found.", { status: 404 });
    }

    return apiSuccess({
      integration,
      status: integration.status,
      message: integration.message
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not load Meet integration.";
    return apiError(message, { status: 500 });
  }
}
