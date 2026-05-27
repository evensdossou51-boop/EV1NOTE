import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { LoginFormLoader } from "@/app/login/login-form-loader";

export default async function LoginPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const rawNext = Array.isArray(params.next) ? params.next[0] : params.next;
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const rawError = Array.isArray(params.error) ? params.error[0] : params.error;
  const rawMessage = Array.isArray(params.message) ? params.message[0] : params.message;
  const nextPath = rawNext && rawNext.startsWith("/") ? rawNext : "/welcome";
  const initialEmail = rawEmail ?? "";
  const authError = rawError ?? null;
  const infoMessage = rawMessage ?? null;

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (user) {
    redirect(nextPath);
  }

  return (
    <div className="min-h-screen px-4 py-10">
      <LoginFormLoader
        nextPath={nextPath}
        initialEmail={initialEmail}
        initialError={authError}
        initialMessage={infoMessage}
      />
    </div>
  );
}
