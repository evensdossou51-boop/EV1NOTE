import { env } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";

type MaybeProviderSession = {
  provider_token?: string | null;
  provider_refresh_token?: string | null;
};

interface StoreGoogleTokenParams {
  userId: string;
  providerEmail?: string | null;
  session: MaybeProviderSession | null;
}

function tokenExpiresAt(expiresInSeconds = 3300) {
  return new Date(Date.now() + expiresInSeconds * 1000).toISOString();
}

export async function storeGoogleOAuthTokens({
  userId,
  providerEmail,
  session
}: StoreGoogleTokenParams) {
  const accessToken = session?.provider_token?.trim() ?? "";
  const refreshToken = session?.provider_refresh_token?.trim() ?? "";

  if (!accessToken && !refreshToken) return;

  const supabaseAdmin = createAdminClient();
  const row: Record<string, string> = {
    user_id: userId,
    updated_at: new Date().toISOString()
  };

  if (accessToken) {
    row.access_token = accessToken;
    row.access_token_expires_at = tokenExpiresAt();
  }
  if (refreshToken) {
    row.refresh_token = refreshToken;
  }
  if (providerEmail) {
    row.google_account_email = providerEmail;
  }

  await supabaseAdmin
    .from("google_oauth_tokens")
    .upsert(row, { onConflict: "user_id" });
}

async function refreshGoogleAccessToken(refreshToken: string) {
  if (!env.googleClientId || !env.googleClientSecret) return null;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token"
    })
  });

  if (!response.ok) return null;

  const payload = (await response.json()) as {
    access_token?: string;
    expires_in?: number;
  };

  if (!payload.access_token) return null;

  return {
    accessToken: payload.access_token,
    expiresAt: tokenExpiresAt(payload.expires_in ?? 3300)
  };
}

export async function getStoredGoogleAccessToken(userId: string) {
  const supabaseAdmin = createAdminClient();
  const { data } = await supabaseAdmin
    .from("google_oauth_tokens")
    .select("access_token,refresh_token,access_token_expires_at")
    .eq("user_id", userId)
    .maybeSingle();

  const accessToken =
    typeof data?.access_token === "string" ? data.access_token.trim() : "";
  const refreshToken =
    typeof data?.refresh_token === "string" ? data.refresh_token.trim() : "";
  const expiresAt =
    typeof data?.access_token_expires_at === "string"
      ? new Date(data.access_token_expires_at).getTime()
      : 0;

  if (accessToken && expiresAt > Date.now() + 60_000) {
    return accessToken;
  }

  if (!refreshToken) return accessToken || null;

  const refreshed = await refreshGoogleAccessToken(refreshToken);
  if (!refreshed) return accessToken || null;

  await supabaseAdmin
    .from("google_oauth_tokens")
    .update({
      access_token: refreshed.accessToken,
      access_token_expires_at: refreshed.expiresAt,
      updated_at: new Date().toISOString()
    })
    .eq("user_id", userId);

  return refreshed.accessToken;
}
