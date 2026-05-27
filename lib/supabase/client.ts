"use client";

import { createBrowserClient } from "@supabase/ssr";
import { assertRequiredEnv, env } from "@/lib/env";

export function createClient() {
  assertRequiredEnv(["supabaseUrl", "supabaseAnonKey"]);
  return createBrowserClient(env.supabaseUrl, env.supabaseAnonKey);
}
