import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { storeGoogleOAuthTokens } from "@/lib/google-oauth-tokens";

function safePath(path: string | null) {
  if (!path || !path.startsWith("/") || path.startsWith("//")) return "/welcome";
  return path;
}

export async function GET(request: NextRequest) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  let redirectPath = safePath(requestUrl.searchParams.get("next"));
  const mode = requestUrl.searchParams.get("mode");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) {
      return NextResponse.redirect(
        new URL(`/login?error=${encodeURIComponent(error.message)}`, request.url)
      );
    }

    const [{ data: userData }, { data: sessionData }] = await Promise.all([
      supabase.auth.getUser(),
      supabase.auth.getSession()
    ]);
    const user = userData.user;
    const session = sessionData.session;
    const providerToken = session?.provider_token ?? null;

    if (mode === "google_link") {
      redirectPath = "/dashboard?skip_onboarding=1";
    }

    if (user && providerToken) {
      let googleAccountEmail: string | null = null;
      try {
        const profileRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: {
            Authorization: `Bearer ${providerToken}`
          }
        });
        if (profileRes.ok) {
          const profileJson = (await profileRes.json()) as {
            email?: string;
          };
          googleAccountEmail = profileJson.email ?? null;
        }
      } catch {
        // Ignore profile fetch failures and still mark as connected.
      }

      await supabase.from("user_profiles").upsert(
        {
          user_id: user.id,
          google_connected_at: new Date().toISOString(),
          google_account_email: googleAccountEmail,
          updated_at: new Date().toISOString()
        },
        { onConflict: "user_id" }
      );

      await storeGoogleOAuthTokens({
        userId: user.id,
        providerEmail: googleAccountEmail,
        session
      });
    }
  }

  return NextResponse.redirect(new URL(redirectPath, request.url));
}
