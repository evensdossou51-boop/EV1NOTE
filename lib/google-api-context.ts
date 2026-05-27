import type { NextRequest } from "next/server";
import { apiError } from "@/lib/api-response";
import { getUserOrError } from "@/lib/auth";
import { getGoogleConnectionState } from "@/lib/google-connection";
import { getStoredGoogleAccessToken } from "@/lib/google-oauth-tokens";

export async function resolveGoogleApiContext(
  request: NextRequest,
  options: {
    rateLimitKey: string;
    maxRequests?: number;
    windowSeconds?: number;
    productName?: string;
  }
) {
  const auth = await getUserOrError(request, {
    rateLimit: {
      key: options.rateLimitKey,
      maxRequests: options.maxRequests ?? 40,
      windowSeconds: options.windowSeconds ?? 60
    }
  });
  if (auth.response) {
    return { errorResponse: auth.response } as const;
  }

  const { supabase, user } = auth;
  const [connection, sessionResult] = await Promise.all([
    getGoogleConnectionState(supabase, user.id),
    supabase.auth.getSession()
  ]);

  if (!connection.connected) {
    return {
      errorResponse: apiError(
        `Google ${options.productName ?? "account"} is not connected. Reconnect in Settings.`,
        { status: 400, needsReconnect: true }
      )
    } as const;
  }

  const accessToken =
    sessionResult.data.session?.provider_token ??
    (await getStoredGoogleAccessToken(user.id));

  if (!accessToken) {
    return {
      errorResponse: apiError("Google access token missing. Reconnect Google in Settings.", {
        status: 400,
        needsReconnect: true
      })
    } as const;
  }

  return { supabase, user, accessToken } as const;
}
