import type { SupabaseClient } from "@supabase/supabase-js";

export type DisclaimerKey = "billing_upgrade" | "billing_downgrade";

interface RecordDisclaimerAcceptanceInput {
  supabase: SupabaseClient;
  userId: string;
  disclaimerKey: DisclaimerKey;
  disclaimerVersion: string;
  disclaimerText: string;
  context?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function recordDisclaimerAcceptance({
  supabase,
  userId,
  disclaimerKey,
  disclaimerVersion,
  disclaimerText,
  context,
  ipAddress,
  userAgent
}: RecordDisclaimerAcceptanceInput) {
  const { error } = await supabase.from("legal_disclaimer_acceptances").insert({
    user_id: userId,
    disclaimer_key: disclaimerKey,
    disclaimer_version: disclaimerVersion,
    disclaimer_text: disclaimerText,
    context: context ?? {},
    ip_address: ipAddress ?? null,
    user_agent: userAgent ?? null
  });

  if (error) {
    if (error.code === "42P01") {
      throw new Error(
        "Missing table: legal_disclaimer_acceptances. Run the latest Supabase SQL schema updates first."
      );
    }
    throw new Error(`Could not store disclaimer acceptance: ${error.message}`);
  }
}

