import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { assertRequiredEnv, env } from "@/lib/env";

type CookieToSet = {
  name: string;
  value: string;
  options?: Record<string, unknown>;
};

export async function createClient() {
  assertRequiredEnv(["supabaseUrl", "supabaseAnonKey"]);
  const cookieStore = await cookies();

  return createServerClient(env.supabaseUrl, env.supabaseAnonKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        try {
          cookiesToSet.forEach(({ name, value, options }) => {
            cookieStore.set(name, value, options as never);
          });
        } catch {
          // Safe in Server Components when middleware refreshes tokens.
        }
      }
    }
  });
}
