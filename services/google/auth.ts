import { createClient } from "@/lib/supabase/client";

export async function getGoogleProviderToken() {
  const supabase = createClient();
  const { data } = await supabase.auth.getSession();
  return data.session?.provider_token ?? null;
}
