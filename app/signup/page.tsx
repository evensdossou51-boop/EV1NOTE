import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { SignupClient } from "@/app/signup/signup-client";

type PlanTier = "starter" | "pro";

function resolvePlan(raw: string | string[] | undefined): PlanTier {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value === "pro" ? "pro" : "starter";
}

function resolveCheckoutMessage(raw: string | string[] | undefined) {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (value === "canceled") {
    return "Checkout was canceled. You can continue when you are ready.";
  }
  if (value === "failed") {
    return "Payment was not completed. Please try checkout again.";
  }
  return null;
}

function splitFullName(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: "" };
  }
  return { firstName: parts[0], lastName: parts.slice(1).join(" ") };
}

export default async function SignupPage({
  searchParams
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const plan = resolvePlan(params.plan);
  const checkoutMessage = resolveCheckoutMessage(params.checkout);

  const supabase = await createClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  const initialProfile = user
    ? await supabase
        .from("user_profiles")
        .select("first_name,last_name,phone_number,onboarding_completed_at")
        .eq("user_id", user.id)
        .maybeSingle()
    : null;

  const userFullName =
    typeof user?.user_metadata?.full_name === "string"
      ? user.user_metadata.full_name
      : typeof user?.user_metadata?.name === "string"
        ? user.user_metadata.name
        : "";
  const googleName = splitFullName(userFullName);
  const firstName = initialProfile?.data?.first_name ?? googleName.firstName;
  const lastName = initialProfile?.data?.last_name ?? googleName.lastName;
  const phoneNumber = initialProfile?.data?.phone_number ?? "";
  const profileComplete = Boolean(
    initialProfile?.data?.onboarding_completed_at &&
      firstName.trim() &&
      lastName.trim() &&
      phoneNumber.trim()
  );

  return (
    <main className="min-h-screen overflow-x-hidden bg-slate-50 px-3 py-4 sm:px-4 sm:py-10">
      <div className="mx-auto w-[calc(100vw-1.5rem)] min-w-0 max-w-xl rounded-2xl border border-border bg-white p-4 shadow-card sm:w-full sm:rounded-3xl sm:p-8">
        <div className="mb-3 flex items-start justify-between gap-3 sm:mb-4 sm:items-center">
          <h1 className="text-xl font-semibold leading-tight text-ink sm:text-2xl">Create your EasyNote account</h1>
          <Link href="/" className="text-sm text-slate-500 hover:text-slate-700">
            Back
          </Link>
        </div>

        <p className="rounded-xl bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-800 sm:text-sm">
          EasyNote uses Google login only. During account creation, approve access
          once so Calendar, Tasks, Gmail, Contacts, Docs, Sheets, and Meet are ready.
        </p>

        <p className="mt-3 text-xs text-slate-600 sm:text-sm">
          Selected plan:{" "}
          <span className="font-medium text-slate-900">
            {plan === "pro" ? "Pro ($35/mo)" : "Starter ($20/mo)"}
          </span>
        </p>

        {checkoutMessage ? (
          <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800 sm:text-sm">
            {checkoutMessage}
          </p>
        ) : null}

        <SignupClient
          plan={plan}
          authenticated={Boolean(user)}
          initialEmail={user?.email ?? ""}
          initialFirstName={firstName}
          initialLastName={lastName}
          initialPhone={phoneNumber}
          profileComplete={profileComplete}
        />
      </div>
    </main>
  );
}
