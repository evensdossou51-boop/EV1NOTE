import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { assertRequiredEnv, env } from "@/lib/env";

export function createAdminClient() {
  assertRequiredEnv(["supabaseUrl", "supabaseServiceRoleKey"]);

  return createSupabaseClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false
    }
  });
}
