import { ForgotPasswordFormLoader } from "@/app/forgot-password/forgot-password-form-loader";

export default async function ForgotPasswordPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const rawEmail = Array.isArray(params.email) ? params.email[0] : params.email;
  const rawMessage = Array.isArray(params.message) ? params.message[0] : params.message;

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-10">
      <ForgotPasswordFormLoader
        initialEmail={rawEmail ?? ""}
        initialMessage={rawMessage ?? null}
      />
    </main>
  );
}

